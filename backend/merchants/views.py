from decimal import Decimal
from django.db.models import Q, Sum
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from config.permissions import IsMerchant
from settlements.models import SettlementBatch
from settlements.serializers import SettlementBatchSerializer
from transactions.models import Transaction
from transactions.serializers import TransactionSerializer


class MerchantDashboardView(APIView):
    permission_classes = [IsMerchant]

    def get(self, request):
        merchant = request.user.merchant_profile
        txns = (
            Transaction.objects.filter(merchant=merchant)
            .select_related('customer', 'merchant', 'settlement_link__settlement_batch')
        )

        total_incoming_payments = txns.count()
        successful_qs = txns.filter(status=Transaction.STATUS_LEDGER_POSTED)
        pending_qs = txns.filter(status=Transaction.STATUS_PENDING)
        failed_qs = txns.filter(status=Transaction.STATUS_FAILED)

        successful_volume = successful_qs.aggregate(total=Sum('amount'))['total'] or Decimal('0.00')
        pending_volume = pending_qs.aggregate(total=Sum('amount'))['total'] or Decimal('0.00')
        recent_transactions = TransactionSerializer(txns[:5], many=True).data

        return Response({
            'merchant_name': merchant.name,
            'merchant_id': merchant.merchant_id,
            'pos_status': merchant.pos_status,
            'total_incoming_payments': total_incoming_payments,
            'total_successful_payments': successful_qs.count(),
            'successful_volume': str(successful_volume),
            'pending_payments': pending_qs.count(),
            'pending_volume': str(pending_volume),
            'failed_payments': failed_qs.count(),
            'total_payable_balance': str(merchant.payable_balance),
            'outstanding_payable_balance': str(merchant.outstanding_payable_balance),
            'currency': 'LRD',
            'recent_transactions': recent_transactions,
        })


class MerchantIncomingPaymentsView(APIView):
    permission_classes = [IsMerchant]

    def get(self, request):
        merchant = request.user.merchant_profile
        qs = (
            Transaction.objects.filter(merchant=merchant)
            .select_related('customer', 'merchant', 'settlement_link__settlement_batch')
        )

        status_filter = request.query_params.get('status')
        if status_filter:
            qs = qs.filter(status=status_filter)

        category_filter = request.query_params.get('category')
        if category_filter:
            qs = qs.filter(category=category_filter)

        search = request.query_params.get('search')
        if search:
            qs = qs.filter(
                Q(transaction_id__icontains=search)
                | Q(customer__name__icontains=search)
                | Q(customer__mobile__icontains=search)
            )

        paginator = PageNumberPagination()
        paginator.page_size = int(request.query_params.get('page_size', 10))
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(TransactionSerializer(page, many=True).data)


class MerchantPayableBalanceView(APIView):
    permission_classes = [IsMerchant]

    def get(self, request):
        merchant = request.user.merchant_profile
        settled_total = (
            SettlementBatch.objects.filter(merchant=merchant)
            .aggregate(total=Sum('total_amount'))['total']
            or Decimal('0.00')
        )
        return Response({
            'merchant_id': merchant.merchant_id,
            'merchant_name': merchant.name,
            'total_payable_balance': str(merchant.payable_balance),
            'outstanding_payable_balance': str(merchant.outstanding_payable_balance),
            'total_settled_amount': str(settled_total),
            'currency': 'LRD',
        })


class MerchantSettlementHistoryView(APIView):
    permission_classes = [IsMerchant]

    def get(self, request):
        merchant = request.user.merchant_profile
        batches = (
            SettlementBatch.objects.filter(merchant=merchant)
            .select_related('merchant')
            .prefetch_related('settlement_transactions__transaction__customer')
        )
        settled_total = batches.aggregate(total=Sum('total_amount'))['total'] or Decimal('0.00')
        return Response({
            'total_payable_balance': str(merchant.payable_balance),
            'outstanding_payable_balance': str(merchant.outstanding_payable_balance),
            'total_settled_amount': str(settled_total),
            'currency': 'LRD',
            'settlements': SettlementBatchSerializer(batches, many=True).data,
        })

