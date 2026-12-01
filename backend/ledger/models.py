from decimal import Decimal
from django.db import models
from django.db.models import Q


class LedgerEntry(models.Model):
    entry_id = models.CharField(max_length=50, unique=True, db_index=True)
    transaction = models.ForeignKey(
        'transactions.Transaction',
        on_delete=models.PROTECT,
        related_name='ledger_entries',
    )
    account = models.CharField(max_length=120, db_index=True)
    debit_amount = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal('0.00'),
    )
    credit_amount = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal('0.00'),
    )
    description = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at', '-id']
        constraints = [
            models.CheckConstraint(
                condition=Q(debit_amount__gte=Decimal('0.00')) & Q(credit_amount__gte=Decimal('0.00')),
                name='ledger_amounts_non_negative',
            ),
        ]

    def __str__(self):
        return f"{self.entry_id} | {self.account} | DR {self.debit_amount} / CR {self.credit_amount}"

