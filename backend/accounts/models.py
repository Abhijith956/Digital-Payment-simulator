from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    ROLE_CUSTOMER = 'CUSTOMER'
    ROLE_MERCHANT = 'MERCHANT'
    ROLE_ADMIN = 'ADMIN'

    ROLE_CHOICES = [
        (ROLE_CUSTOMER, 'Customer'),
        (ROLE_MERCHANT, 'Merchant'),
        (ROLE_ADMIN, 'Admin'),
    ]

    phone = models.CharField(max_length=20, blank=True, null=True, unique=True)
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default=ROLE_CUSTOMER, db_index=True)

    def __str__(self):
        return f"{self.username} ({self.role})"

