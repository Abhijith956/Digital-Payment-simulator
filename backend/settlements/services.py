from collections import defaultdict
from decimal import Decimal
import uuid
from django.db import transaction as db_transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from config.events import ADMIN_GROUP, customer_group, merchant_group, publish_event
from merchants.models import Merchant
from transactions.models import Transaction
from .models import SettlementBatch, SettlementTransaction


def _generate_batch_reference():
    stamp = timezone.now().strftime('%Y%m%d%H%M%S')
    short = uuid.uuid4().hex[:6].upper()
    return f"SET-{stamp}-{short}"


def create_settlement_batches(merchant_identifier=None):
    """
    Identify unsettled LEDGER_POSTED transactions, group by merchant,
    create SETTLEMENT_SIMULATED_ONLY batches atomically, link transactions,
    and update merchant outstanding payable balances.
    """
    with db_transaction.atomic():
        settled_txn_ids = SettlementTransaction.objects.values_list('transaction_id', flat=True)
        eligible_qs = (
            Transaction.objects.select_for_update(of=('self',))
            .filter(status=Transaction.STATUS_LEDGER_POSTED)
            .exclude(id__in=settled_txn_ids)
            .order_by('id')
        )

        if merchant_identifier:
            if str(merchant_identifier).isdigit():
                eligible_qs = eligible_qs.filter(merchant_id=int(merchant_identifier))
            else:
                merchant_obj = Merchant.objects.filter(merchant_id=merchant_identifier).first()
                if not merchant_obj:
                    raise ValidationError({'detail': f'Merchant {merchant_identifier} not found.'})
                eligible_qs = eligible_qs.filter(merchant_id=merchant_obj.id)

        eligible_transactions = list(eligible_qs)
        if not eligible_transactions:
            raise ValidationError({
                'detail': 'No eligible unsettled LEDGER_POSTED transactions available for settlement.'
            })

        grouped = defaultdict(list)
        for txn in eligible_transactions:
            grouped[txn.merchant_id].append(txn)

        created_batches = []
        pending_notifications = []
        for merchant_pk in sorted(grouped.keys()):
            merchant_txns = grouped[merchant_pk]
            merchant = Merchant.objects.select_for_update().get(id=merchant_pk)
            batch_total = sum((t.amount for t in merchant_txns), Decimal('0.00'))

            batch = SettlementBatch.objects.create(
                batch_reference=_generate_batch_reference(),
                merchant=merchant,
                total_amount=batch_total,
                transaction_count=len(merchant_txns),
                status=SettlementBatch.STATUS_SIMULATED_ONLY,
            )

            SettlementTransaction.objects.bulk_create([
                SettlementTransaction(settlement_batch=batch, transaction=txn)
                for txn in merchant_txns
            ])

            new_outstanding = merchant.outstanding_payable_balance - batch_total
            merchant.outstanding_payable_balance = max(Decimal('0.00'), new_outstanding)
            merchant.save(update_fields=['outstanding_payable_balance'])

            created_batches.append(batch)

            customer_txn_map = defaultdict(list)
            for t in merchant_txns:
                customer_txn_map[t.customer_id].append(t.transaction_id)

            pending_notifications.append({
                'merchant_pk': merchant.id,
                'merchant_id': merchant.merchant_id,
                'batch_reference': batch.batch_reference,
                'total_amount': str(batch.total_amount),
                'transaction_count': batch.transaction_count,
                'status': batch.status,
                'payable_balance': str(merchant.payable_balance),
                'outstanding_payable_balance': str(merchant.outstanding_payable_balance),
                'customer_txn_map': dict(customer_txn_map),
            })

        def _notify_settlements():
            for item in pending_notifications:
                batch_payload = {
                    'batch_reference': item['batch_reference'],
                    'merchant_id': item['merchant_id'],
                    'total_amount': item['total_amount'],
                    'transaction_count': item['transaction_count'],
                    'status': item['status'],
                }
                m_group = merchant_group(item['merchant_pk'])
                publish_event(m_group, 'merchant.settlement_created', batch_payload)
                publish_event(m_group, 'merchant.settlement_updated', batch_payload)
                publish_event(m_group, 'merchant.payable_updated', {
                    'merchant_id': item['merchant_id'],
                    'payable_balance': item['payable_balance'],
                    'outstanding_payable_balance': item['outstanding_payable_balance'],
                    'currency': 'LRD',
                })

                for cust_id, txn_ids in item['customer_txn_map'].items():
                    publish_event(
                        customer_group(cust_id),
                        'transaction.settlement_updated',
                        {
                            'batch_reference': item['batch_reference'],
                            'transaction_ids': txn_ids,
                            'status': item['status'],
                        },
                    )

                publish_event(ADMIN_GROUP, 'admin.settlement_created', batch_payload)
                publish_event(ADMIN_GROUP, 'admin.settlement_updated', batch_payload)

        db_transaction.on_commit(_notify_settlements)
        return created_batches

