from decimal import Decimal
from django.db import models
from django.db.models import Q


class Transaction(models.Model):
    CATEGORY_FOOD = 'Food'
    CATEGORY_WATER = 'Water'
    CATEGORY_CHOICES = [
        (CATEGORY_FOOD, 'Food'),
        (CATEGORY_WATER, 'Water'),
    ]

    STATUS_PENDING = 'PROVIDER_PENDING'
    STATUS_LEDGER_POSTED = 'LEDGER_POSTED'
    STATUS_FAILED = 'FAILED'
    STATUS_CHOICES = [
        (STATUS_PENDING, 'Provider Pending'),
        (STATUS_LEDGER_POSTED, 'Ledger Posted'),
        (STATUS_FAILED, 'Failed'),
    ]

    transaction_id = models.CharField(max_length=50, unique=True, db_index=True)
    customer = models.ForeignKey(
        'customers.Customer',
        on_delete=models.PROTECT,
        related_name='transactions',
    )
    merchant = models.ForeignKey(
        'merchants.Merchant',
        on_delete=models.PROTECT,
        related_name='transactions',
    )
    amount = models.DecimalField(max_digits=14, decimal_places=2)
    currency = models.CharField(max_length=10, default='LRD')
    category = models.CharField(max_length=20, choices=CATEGORY_CHOICES, db_index=True)
    status = models.CharField(
        max_length=30,
        choices=STATUS_CHOICES,
        default=STATUS_PENDING,
        db_index=True,
    )
    failure_reason = models.CharField(max_length=255, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at', '-id']
        constraints = [
            models.CheckConstraint(
                condition=Q(amount__gt=Decimal('0.00')),
                name='transaction_amount_positive',
            ),
        ]

    def __str__(self):
        return f"{self.transaction_id} ({self.amount} {self.currency} - {self.status})"

