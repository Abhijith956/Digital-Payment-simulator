from decimal import Decimal
from rest_framework import serializers
from merchants.models import Merchant
from .models import Transaction


class TransactionSerializer(serializers.ModelSerializer):
    customer_name = serializers.CharField(source='customer.name', read_only=True)
    customer_mobile = serializers.CharField(source='customer.mobile', read_only=True)
    merchant_id = serializers.CharField(source='merchant.merchant_id', read_only=True)
    merchant_name = serializers.CharField(source='merchant.name', read_only=True)
    settlement_batch_reference = serializers.SerializerMethodField()

    class Meta:
        model = Transaction
        fields = [
            'id',
            'transaction_id',
            'customer_name',
            'customer_mobile',
            'merchant_id',
            'merchant_name',
            'amount',
            'currency',
            'category',
            'status',
            'failure_reason',
            'settlement_batch_reference',
            'created_at',
            'updated_at',
        ]

    def get_settlement_batch_reference(self, obj):
        link = getattr(obj, 'settlement_link', None)
        if link:
            return link.settlement_batch.batch_reference
        return None


class InitiatePaymentSerializer(serializers.Serializer):
    merchant = serializers.CharField(required=True)
    amount = serializers.DecimalField(max_digits=14, decimal_places=2, required=True)
    category = serializers.ChoiceField(
        choices=[Transaction.CATEGORY_FOOD, Transaction.CATEGORY_WATER],
        required=True,
    )

    def validate_amount(self, value):
        if value <= Decimal('0.00'):
            raise serializers.ValidationError('Amount must be greater than zero.')
        return value

    def validate_merchant(self, value):
        merchant = None
        if str(value).isdigit():
            merchant = Merchant.objects.filter(id=int(value)).first()
        if not merchant:
            merchant = Merchant.objects.filter(merchant_id=str(value).strip()).first()
        if not merchant:
            raise serializers.ValidationError('Selected merchant does not exist.')
        if merchant.pos_status != Merchant.POS_ACTIVE:
            raise serializers.ValidationError('Selected merchant POS is inactive.')
        return merchant

