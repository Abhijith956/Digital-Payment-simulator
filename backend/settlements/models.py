from decimal import Decimal
from django.db import models
from django.db.models import Q


class SettlementBatch(models.Model):
    STATUS_SIMULATED_ONLY = 'SETTLEMENT_SIMULATED_ONLY'
    STATUS_CHOICES = [
        (STATUS_SIMULATED_ONLY, 'Settlement Simulated Only'),
    ]

    batch_reference = models.CharField(max_length=60, unique=True, db_index=True)
    merchant = models.ForeignKey(
        'merchants.Merchant',
        on_delete=models.PROTECT,
        related_name='settlement_batches',
    )
    total_amount = models.DecimalField(max_digits=14, decimal_places=2)
    transaction_count = models.PositiveIntegerField(default=0)
    status = models.CharField(
        max_length=40,
        choices=STATUS_CHOICES,
        default=STATUS_SIMULATED_ONLY,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at', '-id']
        constraints = [
            models.CheckConstraint(
                condition=Q(total_amount__gt=Decimal('0.00')),
                name='settlement_batch_amount_positive',
            ),
        ]

    def __str__(self):
        return f"{self.batch_reference} ({self.merchant.merchant_id}: {self.total_amount} LRD)"


class SettlementTransaction(models.Model):
    settlement_batch = models.ForeignKey(
        SettlementBatch,
        on_delete=models.CASCADE,
        related_name='settlement_transactions',
    )
    transaction = models.OneToOneField(
        'transactions.Transaction',
        on_delete=models.PROTECT,
        related_name='settlement_link',
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['id']

    def __str__(self):
        return f"{self.settlement_batch.batch_reference} -> {self.transaction.transaction_id}"

