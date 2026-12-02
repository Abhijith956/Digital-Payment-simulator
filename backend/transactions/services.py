import uuid
from decimal import Decimal
from django.db import transaction as db_transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from config.events import ADMIN_GROUP, customer_group, merchant_group, publish_event
from ledger.models import LedgerEntry
from merchants.models import Merchant
from wallets.models import Wallet
from .models import Transaction


def _txn_event_payload(txn):
    return {
        'transaction_id': txn.transaction_id,
        'status': txn.status,
        'amount': str(txn.amount),
        'currency': txn.currency,
        'category': txn.category,
        'customer_id': txn.customer_id,
        'merchant_id': txn.merchant.merchant_id,
        'merchant_name': txn.merchant.name,
        'failure_reason': txn.failure_reason,
    }


def generate_reference(prefix):
    stamp = timezone.now().strftime('%Y%m%d%H%M%S')
    short = uuid.uuid4().hex[:6].upper()
    return f"{prefix}-{stamp}-{short}"


def initiate_customer_payment(customer, merchant, amount, category):
    """Create a PROVIDER_PENDING transaction without deducting wallet balance."""
    if merchant.pos_status != Merchant.POS_ACTIVE:
        raise ValidationError({'merchant': 'Selected merchant POS is currently inactive.'})

    if category not in (Transaction.CATEGORY_FOOD, Transaction.CATEGORY_WATER):
        raise ValidationError({'category': 'Category must be either Food or Water.'})

    if amount is None or amount <= Decimal('0.00'):
        raise ValidationError({'amount': 'Amount must be greater than zero.'})

    wallet = getattr(customer, 'wallet', None)
    if not wallet:
        raise ValidationError({'wallet': 'Customer wallet not found.'})

    if amount > wallet.balance:
        raise ValidationError({
            'amount': f'Amount ({amount} LRD) exceeds available wallet balance ({wallet.balance} LRD).'
        })

    with db_transaction.atomic():
        txn = Transaction.objects.create(
            transaction_id=generate_reference('TXN'),
            customer=customer,
            merchant=merchant,
            amount=amount,
            currency=wallet.currency,
            category=category,
            status=Transaction.STATUS_PENDING,
        )
        payload = _txn_event_payload(txn)

        def _notify():
            publish_event(customer_group(customer.id), 'transaction.created', payload)
            publish_event(merchant_group(merchant.id), 'merchant.transaction_updated', payload)
            publish_event(ADMIN_GROUP, 'admin.transaction_created', payload)

        db_transaction.on_commit(_notify)
        return txn


def simulate_payment_success(transaction_id):
    """
    Atomically settle a PROVIDER_PENDING transaction:
    - Lock Transaction, Wallet, and Merchant
    - Recheck status == PROVIDER_PENDING and sufficient wallet balance
    - Deduct customer wallet balance
    - Increase merchant payable balances
    - Post balanced double-entry ledger records
    """
    with db_transaction.atomic():
        txn = (
            Transaction.objects.select_for_update()
            .filter(transaction_id=transaction_id)
            .first()
        )
        if not txn:
            raise ValidationError({'detail': 'Transaction not found.'})

        if txn.status != Transaction.STATUS_PENDING:
            raise ValidationError({
                'detail': f'Transaction {txn.transaction_id} has already been processed (status: {txn.status}).'
            })

        wallet = Wallet.objects.select_for_update().get(customer_id=txn.customer_id)
        merchant = Merchant.objects.select_for_update().get(id=txn.merchant_id)

        if wallet.balance < txn.amount:
            raise ValidationError({
                'detail': (
                    f'Insufficient wallet balance ({wallet.balance} {wallet.currency}) '
                    f'to process transaction of {txn.amount} {txn.currency}.'
                )
            })

        wallet.balance = wallet.balance - txn.amount
        wallet.save(update_fields=['balance', 'updated_at'])

        merchant.payable_balance = merchant.payable_balance + txn.amount
        merchant.outstanding_payable_balance = merchant.outstanding_payable_balance + txn.amount
        merchant.save(update_fields=['payable_balance', 'outstanding_payable_balance'])

        txn.status = Transaction.STATUS_LEDGER_POSTED
        txn.failure_reason = ''
        txn.save(update_fields=['status', 'failure_reason', 'updated_at'])

        LedgerEntry.objects.create(
            entry_id=generate_reference('LDG-DR'),
            transaction=txn,
            account=f"CUSTOMER_WALLET:{wallet.wallet_id}",
            debit_amount=txn.amount,
            credit_amount=Decimal('0.00'),
            description=f"Debit customer wallet for {txn.category} payment to {merchant.name} ({txn.transaction_id})",
        )
        LedgerEntry.objects.create(
            entry_id=generate_reference('LDG-CR'),
            transaction=txn,
            account=f"MERCHANT_PAYABLE:{merchant.merchant_id}",
            debit_amount=Decimal('0.00'),
            credit_amount=txn.amount,
            description=f"Credit merchant payable for {txn.category} payment from {txn.customer.name} ({txn.transaction_id})",
        )

        txn_payload = _txn_event_payload(txn)
        wallet_payload = {
            'wallet_id': wallet.wallet_id,
            'balance': str(wallet.balance),
            'currency': wallet.currency,
            'transaction_id': txn.transaction_id,
        }
        merchant_payable_payload = {
            'merchant_id': merchant.merchant_id,
            'payable_balance': str(merchant.payable_balance),
            'outstanding_payable_balance': str(merchant.outstanding_payable_balance),
            'currency': txn.currency,
            'transaction_id': txn.transaction_id,
        }
        admin_processed_payload = {**txn_payload, 'outcome': 'SUCCESS'}

        def _notify_success():
            c_group = customer_group(txn.customer_id)
            m_group = merchant_group(txn.merchant_id)
            publish_event(c_group, 'transaction.updated', txn_payload)
            publish_event(c_group, 'payment.success', txn_payload)
            publish_event(c_group, 'wallet.balance_updated', wallet_payload)

            publish_event(m_group, 'merchant.transaction_updated', txn_payload)
            publish_event(m_group, 'merchant.payment_received', txn_payload)
            publish_event(m_group, 'merchant.payable_updated', merchant_payable_payload)

            publish_event(ADMIN_GROUP, 'admin.transaction_updated', txn_payload)
            publish_event(ADMIN_GROUP, 'admin.payment_processed', admin_processed_payload)
            publish_event(ADMIN_GROUP, 'admin.ledger_updated', {'transaction_id': txn.transaction_id})

        db_transaction.on_commit(_notify_success)
        return txn


def simulate_payment_failure(transaction_id, reason='Simulated provider callback failure'):
    """Atomically mark a PROVIDER_PENDING transaction as FAILED without financial postings."""
    with db_transaction.atomic():
        txn = (
            Transaction.objects.select_for_update()
            .filter(transaction_id=transaction_id)
            .first()
        )
        if not txn:
            raise ValidationError({'detail': 'Transaction not found.'})

        if txn.status != Transaction.STATUS_PENDING:
            raise ValidationError({
                'detail': f'Transaction {txn.transaction_id} has already been processed (status: {txn.status}).'
            })

        txn.status = Transaction.STATUS_FAILED
        txn.failure_reason = reason or 'Simulated provider callback failure'
        txn.save(update_fields=['status', 'failure_reason', 'updated_at'])

        txn_payload = _txn_event_payload(txn)
        admin_processed_payload = {**txn_payload, 'outcome': 'FAILED'}

        def _notify_failure():
            c_group = customer_group(txn.customer_id)
            m_group = merchant_group(txn.merchant_id)
            publish_event(c_group, 'transaction.updated', txn_payload)
            publish_event(c_group, 'payment.failed', txn_payload)

            publish_event(m_group, 'merchant.transaction_updated', txn_payload)

            publish_event(ADMIN_GROUP, 'admin.transaction_updated', txn_payload)
            publish_event(ADMIN_GROUP, 'admin.payment_processed', admin_processed_payload)

        db_transaction.on_commit(_notify_failure)
        return txn

