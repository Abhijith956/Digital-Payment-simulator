import uuid
from decimal import Decimal
from django.db import transaction as db_transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from ledger.models import LedgerEntry
from merchants.models import Merchant
from wallets.models import Wallet
from .models import Transaction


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

    return Transaction.objects.create(
        transaction_id=generate_reference('TXN'),
        customer=customer,
        merchant=merchant,
        amount=amount,
        currency=wallet.currency,
        category=category,
        status=Transaction.STATUS_PENDING,
    )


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
        return txn

