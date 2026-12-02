from decimal import Decimal
import uuid
from django.db import transaction as db_transaction
from django.db.models import Sum
from django.utils import timezone

from config.events import ADMIN_GROUP, publish_event

from ledger.models import LedgerEntry
from merchants.models import Merchant
from settlements.models import SettlementBatch, SettlementTransaction
from transactions.models import Transaction
from .models import Reconciliation


def _generate_reconciliation_reference():
    stamp = timezone.now().strftime('%Y%m%d%H%M%S')
    short = uuid.uuid4().hex[:6].upper()
    return f"REC-{stamp}-{short}"


def run_reconciliation():
    """
    Compare successful transactions, ledger entries, debit/credit totals,
    settlement batches, and merchant payable balances. Persist result in PostgreSQL.
    """
    discrepancies = []

    ledger_agg = LedgerEntry.objects.aggregate(
        total_debits=Sum('debit_amount'),
        total_credits=Sum('credit_amount'),
    )
    total_debits = ledger_agg['total_debits'] or Decimal('0.00')
    total_credits = ledger_agg['total_credits'] or Decimal('0.00')

    ledger_balanced = total_debits == total_credits
    if not ledger_balanced:
        discrepancies.append({
            'type': 'LEDGER_IMBALANCE',
            'message': f'Total debits ({total_debits} LRD) do not equal total credits ({total_credits} LRD).',
        })

    posted_txns = Transaction.objects.filter(status=Transaction.STATUS_LEDGER_POSTED).prefetch_related('ledger_entries')
    posted_volume = Decimal('0.00')
    for txn in posted_txns:
        posted_volume += txn.amount
        entries = list(txn.ledger_entries.all())
        if len(entries) < 2:
            discrepancies.append({
                'type': 'MISSING_LEDGER_ENTRIES',
                'transaction_id': txn.transaction_id,
                'message': f'Transaction {txn.transaction_id} is LEDGER_POSTED but has {len(entries)} ledger entries.',
            })
            continue

        txn_debits = sum((e.debit_amount for e in entries), Decimal('0.00'))
        txn_credits = sum((e.credit_amount for e in entries), Decimal('0.00'))
        if txn_debits != txn.amount or txn_credits != txn.amount:
            discrepancies.append({
                'type': 'TRANSACTION_LEDGER_MISMATCH',
                'transaction_id': txn.transaction_id,
                'message': (
                    f'Transaction {txn.transaction_id} amount ({txn.amount}) mismatches '
                    f'ledger debits ({txn_debits}) / credits ({txn_credits}).'
                ),
            })

    if total_debits != posted_volume or total_credits != posted_volume:
        discrepancies.append({
            'type': 'VOLUME_LEDGER_MISMATCH',
            'message': (
                f'Successful transaction volume ({posted_volume} LRD) mismatches '
                f'ledger debits ({total_debits} LRD) / credits ({total_credits} LRD).'
            ),
        })

    non_posted_with_ledger = Transaction.objects.exclude(
        status=Transaction.STATUS_LEDGER_POSTED
    ).filter(ledger_entries__isnull=False).distinct()
    for txn in non_posted_with_ledger:
        discrepancies.append({
            'type': 'INVALID_LEDGER_POSTING',
            'transaction_id': txn.transaction_id,
            'message': f'Non-successful transaction {txn.transaction_id} ({txn.status}) has ledger entries.',
        })

    non_posted_settled = SettlementTransaction.objects.exclude(
        transaction__status=Transaction.STATUS_LEDGER_POSTED
    ).select_related('transaction', 'settlement_batch')
    for st in non_posted_settled:
        discrepancies.append({
            'type': 'INVALID_SETTLED_TRANSACTION',
            'transaction_id': st.transaction.transaction_id,
            'batch_reference': st.settlement_batch.batch_reference,
            'message': (
                f'Transaction {st.transaction.transaction_id} with status {st.transaction.status} '
                f'is linked to settlement batch {st.settlement_batch.batch_reference}.'
            ),
        })

    batches = SettlementBatch.objects.prefetch_related('settlement_transactions__transaction').all()
    total_settled_amount = Decimal('0.00')
    settlement_status_ok = True
    for batch in batches:
        total_settled_amount += batch.total_amount
        links = list(batch.settlement_transactions.all())
        linked_sum = sum((l.transaction.amount for l in links), Decimal('0.00'))

        if batch.status != SettlementBatch.STATUS_SIMULATED_ONLY:
            settlement_status_ok = False
            discrepancies.append({
                'type': 'UNEXPECTED_SETTLEMENT_STATUS',
                'batch_reference': batch.batch_reference,
                'message': f'Settlement batch {batch.batch_reference} has unexpected status {batch.status}.',
            })

        if len(links) != batch.transaction_count or linked_sum != batch.total_amount:
            settlement_status_ok = False
            discrepancies.append({
                'type': 'SETTLEMENT_BATCH_MISMATCH',
                'batch_reference': batch.batch_reference,
                'message': (
                    f'Settlement batch {batch.batch_reference} recorded count/amount '
                    f'({batch.transaction_count} / {batch.total_amount}) mismatches linked transactions '
                    f'({len(links)} / {linked_sum}).'
                ),
            })

    for merchant in Merchant.objects.all():
        m_posted = (
            Transaction.objects.filter(merchant=merchant, status=Transaction.STATUS_LEDGER_POSTED)
            .aggregate(total=Sum('amount'))['total']
            or Decimal('0.00')
        )
        m_settled = (
            SettlementBatch.objects.filter(merchant=merchant)
            .aggregate(total=Sum('total_amount'))['total']
            or Decimal('0.00')
        )
        expected_outstanding = m_posted - m_settled
        if merchant.payable_balance != m_posted or merchant.outstanding_payable_balance != expected_outstanding:
            settlement_status_ok = False
            discrepancies.append({
                'type': 'MERCHANT_PAYABLE_MISMATCH',
                'merchant_id': merchant.merchant_id,
                'message': (
                    f'Merchant {merchant.merchant_id} payable ({merchant.payable_balance}) or '
                    f'outstanding ({merchant.outstanding_payable_balance}) mismatches expected '
                    f'({m_posted} / {expected_outstanding}).'
                ),
            })

    overall_status = (
        Reconciliation.STATUS_MATCHED if not discrepancies else Reconciliation.STATUS_DISCREPANCY
    )
    ledger_status = (
        Reconciliation.LEDGER_BALANCED if ledger_balanced else Reconciliation.LEDGER_UNBALANCED
    )
    settlement_status = (
        Reconciliation.SETTLEMENT_SIMULATED_ONLY
        if settlement_status_ok and not discrepancies
        else Reconciliation.SETTLEMENT_DISCREPANCY
    )

    settled_txn_count = SettlementTransaction.objects.count()
    unsettled_posted_count = Transaction.objects.filter(
        status=Transaction.STATUS_LEDGER_POSTED,
        settlement_link__isnull=True,
    ).count()

    details = {
        'successful_transactions_count': posted_txns.count(),
        'successful_transactions_volume': str(posted_volume),
        'ledger_entries_count': LedgerEntry.objects.count(),
        'total_debits': str(total_debits),
        'total_credits': str(total_credits),
        'settlement_batches_count': batches.count(),
        'settled_transactions_count': settled_txn_count,
        'unsettled_successful_transactions_count': unsettled_posted_count,
        'total_settled_amount': str(total_settled_amount),
        'discrepancy_count': len(discrepancies),
        'discrepancies': discrepancies,
        'summary': (
            'All successful transactions, double-entry ledger totals, and simulated settlement batches match.'
            if not discrepancies
            else f'Detected {len(discrepancies)} reconciliation discrepancy(ies).'
        ),
    }

    with db_transaction.atomic():
        record = Reconciliation.objects.create(
            reconciliation_reference=_generate_reconciliation_reference(),
            status=overall_status,
            ledger_status=ledger_status,
            settlement_status=settlement_status,
            details=details,
        )
        payload = {
            'reconciliation_reference': record.reconciliation_reference,
            'status': record.status,
            'ledger_status': record.ledger_status,
            'settlement_status': record.settlement_status,
        }
        db_transaction.on_commit(
            lambda: publish_event(ADMIN_GROUP, 'admin.reconciliation_completed', payload)
        )
        return record

