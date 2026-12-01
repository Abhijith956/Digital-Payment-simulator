from decimal import Decimal
from django.db import models
from django.db.models import Q


class Wallet(models.Model):
    customer = models.OneToOneField(
        'customers.Customer',
        on_delete=models.CASCADE,
        related_name='wallet',
    )
    wallet_id = models.CharField(max_length=40, unique=True, db_index=True)
    balance = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal('0.00'),
    )
    currency = models.CharField(max_length=10, default='LRD')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.CheckConstraint(
                condition=Q(balance__gte=Decimal('0.00')),
                name='wallet_balance_non_negative',
            ),
        ]

    def __str__(self):
        return f"{self.wallet_id} - {self.balance} {self.currency}"

