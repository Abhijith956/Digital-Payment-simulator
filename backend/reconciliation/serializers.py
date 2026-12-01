from rest_framework import serializers
from .models import Reconciliation


class ReconciliationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Reconciliation
        fields = [
            'id',
            'reconciliation_reference',
            'status',
            'ledger_status',
            'settlement_status',
            'details',
            'created_at',
        ]

