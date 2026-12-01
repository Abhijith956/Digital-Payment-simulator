from rest_framework import serializers
from .models import LedgerEntry


class LedgerEntrySerializer(serializers.ModelSerializer):
    transaction_reference = serializers.CharField(source='transaction.transaction_id', read_only=True)
    transaction_status = serializers.CharField(source='transaction.status', read_only=True)

    class Meta:
        model = LedgerEntry
        fields = [
            'id',
            'entry_id',
            'transaction_reference',
            'transaction_status',
            'account',
            'debit_amount',
            'credit_amount',
            'description',
            'created_at',
        ]

