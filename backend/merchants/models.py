from decimal import Decimal
from django.conf import settings
from django.db import models


class Merchant(models.Model):
    POS_ACTIVE = 'ACTIVE'
    POS_INACTIVE = 'INACTIVE'

    POS_STATUS_CHOICES = [
        (POS_ACTIVE, 'Active'),
        (POS_INACTIVE, 'Inactive'),
    ]

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='merchant_profile',
    )
    merchant_id = models.CharField(max_length=50, unique=True, db_index=True)
    name = models.CharField(max_length=150)
    pos_status = models.CharField(max_length=20, choices=POS_STATUS_CHOICES, default=POS_ACTIVE)
    payable_balance = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal('0.00'),
    )
    outstanding_payable_balance = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal('0.00'),
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['id']

    def __str__(self):
        return f"{self.name} ({self.merchant_id})"

