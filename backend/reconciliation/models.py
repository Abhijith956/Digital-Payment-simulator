from django.db import models


class Reconciliation(models.Model):
    STATUS_MATCHED = 'MATCHED'
    STATUS_DISCREPANCY = 'DISCREPANCY'

    LEDGER_BALANCED = 'BALANCED'
    LEDGER_UNBALANCED = 'UNBALANCED'

    SETTLEMENT_SIMULATED_ONLY = 'SIMULATED_ONLY'
    SETTLEMENT_DISCREPANCY = 'DISCREPANCY'

    reconciliation_reference = models.CharField(max_length=60, unique=True, db_index=True)
    status = models.CharField(max_length=40, db_index=True)
    ledger_status = models.CharField(max_length=30, default=LEDGER_BALANCED)
    settlement_status = models.CharField(max_length=40, default=SETTLEMENT_SIMULATED_ONLY)
    details = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at', '-id']

    def __str__(self):
        return f"{self.reconciliation_reference} - {self.status}"

