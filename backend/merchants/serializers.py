from rest_framework import serializers
from .models import Merchant


class MerchantOptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Merchant
        fields = ['id', 'merchant_id', 'name', 'pos_status']


class MerchantSerializer(serializers.ModelSerializer):
    class Meta:
        model = Merchant
        fields = [
            'id',
            'merchant_id',
            'name',
            'pos_status',
            'payable_balance',
            'outstanding_payable_balance',
            'created_at',
        ]

