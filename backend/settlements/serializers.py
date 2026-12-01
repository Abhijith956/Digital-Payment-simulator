from rest_framework import serializers
from .models import SettlementBatch, SettlementTransaction


class SettlementTransactionSerializer(serializers.ModelSerializer):
    transaction_id = serializers.CharField(source='transaction.transaction_id', read_only=True)
    amount = serializers.DecimalField(source='transaction.amount', max_digits=14, decimal_places=2, read_only=True)
    category = serializers.CharField(source='transaction.category', read_only=True)
    customer_name = serializers.CharField(source='transaction.customer.name', read_only=True)
    transaction_date = serializers.DateTimeField(source='transaction.created_at', read_only=True)

    class Meta:
        model = SettlementTransaction
        fields = [
            'id',
            'transaction_id',
            'amount',
            'category',
            'customer_name',
            'transaction_date',
        ]


class SettlementBatchSerializer(serializers.ModelSerializer):
    merchant_id = serializers.CharField(source='merchant.merchant_id', read_only=True)
    merchant_name = serializers.CharField(source='merchant.name', read_only=True)
    included_transactions = SettlementTransactionSerializer(
        source='settlement_transactions',
        many=True,
        read_only=True,
    )

    class Meta:
        model = SettlementBatch
        fields = [
            'id',
            'batch_reference',
            'merchant_id',
            'merchant_name',
            'total_amount',
            'transaction_count',
            'status',
            'created_at',
            'included_transactions',
        ]

