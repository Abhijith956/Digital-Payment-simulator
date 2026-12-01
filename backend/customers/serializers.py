from rest_framework import serializers
from .models import Customer


class CustomerSerializer(serializers.ModelSerializer):
    wallet_id = serializers.CharField(source='wallet.wallet_id', read_only=True)
    balance = serializers.DecimalField(
        source='wallet.balance', max_digits=14, decimal_places=2, read_only=True
    )
    currency = serializers.CharField(source='wallet.currency', read_only=True)

    class Meta:
        model = Customer
        fields = [
            'id',
            'name',
            'mobile',
            'wallet_id',
            'balance',
            'currency',
            'created_at',
        ]

