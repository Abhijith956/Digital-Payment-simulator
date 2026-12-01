from decimal import Decimal
from django.db.models import Count, Q, Sum
from django.db.models.functions import TruncDate
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from config.permissions import IsAdminRole
from customers.models import Customer
from customers.serializers import CustomerSerializer
from ledger.models import LedgerEntry
from ledger.serializers import LedgerEntrySerializer
from merchants.models import Merchant
from merchants.serializers import MerchantSerializer
from settlements.models import SettlementBatch
from .models import Transaction
from .serializers import TransactionSerializer
from .services import simulate_payment_failure, simulate_payment_success


class AdminDashboardView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        total_customers = Customer.objects.count()
        total_merchants = Merchant.objects.count()

        txns = Transaction.objects.all()
        total_transactions = txns.count()
        successful_qs = txns.filter(status=Transaction.STATUS_LEDGER_POSTED)
        pending_qs = txns.filter(status=Transaction.STATUS_PENDING)
        failed_qs = txns.filter(status=Transaction.STATUS_FAILED)

        successful_transactions = successful_qs.count()
        pending_transactions = pending_qs.count()
        failed_transactions = failed_qs.count()

        total_payment_volume = successful_qs.aggregate(total=Sum('amount'))['total'] or Decimal('0.00')
        total_merchant_payable = (
            Merchant.objects.aggregate(total=Sum('outstanding_payable_balance'))['total']
            or Decimal('0.00')
        )
        total_merchant_earned = (
            Merchant.objects.aggregate(total=Sum('payable_balance'))['total']
            or Decimal('0.00')
        )

        settled_agg = SettlementBatch.objects.aggregate(
            total_settled=Sum('total_amount'),
            batch_count=Count('id'),
        )
        unsettled_eligible_qs = successful_qs.filter(settlement_link__isnull=True)
        unsettled_eligible_amount = (
            unsettled_eligible_qs.aggregate(total=Sum('amount'))['total'] or Decimal('0.00')
        )

        # Charts data
        status_breakdown = []
        for code, label in Transaction.STATUS_CHOICES:
            sub = txns.filter(status=code)
            status_breakdown.append({
                'status': code,
                'name': label,
                'count': sub.count(),
                'amount': float(sub.aggregate(total=Sum('amount'))['total'] or Decimal('0.00')),
            })

        category_breakdown = []
        for code, label in Transaction.CATEGORY_CHOICES:
            sub = txns.filter(category=code)
            posted_sub = successful_qs.filter(category=code)
            category_breakdown.append({
                'name': label,
                'total_count': sub.count(),
                'successful_count': posted_sub.count(),
                'volume': float(posted_sub.aggregate(total=Sum('amount'))['total'] or Decimal('0.00')),
            })

        daily_qs = (
            successful_qs.annotate(day=TruncDate('created_at'))
            .values('day')
            .annotate(volume=Sum('amount'), count=Count('id'))
            .order_by('day')
        )
        daily_volume = [
            {
                'date': item['day'].isoformat() if item['day'] else '',
                'volume': float(item['volume'] or Decimal('0.00')),
                'count': item['count'],
            }
            for item in daily_qs
        ]

        merchant_volume = [
            {
                'merchant_id': m.merchant_id,
                'name': m.name,
                'payable_balance': float(m.payable_balance),
                'outstanding_payable': float(m.outstanding_payable_balance),
            }
            for m in Merchant.objects.all().order_by('id')
        ]

        return Response({
            'total_customers': total_customers,
            'total_merchants': total_merchants,
            'total_transactions': total_transactions,
            'successful_transactions': successful_transactions,
            'pending_transactions': pending_transactions,
            'failed_transactions': failed_transactions,
            'total_payment_volume': str(total_payment_volume),
            'total_merchant_payable_amount': str(total_merchant_payable),
            'total_merchant_earned_amount': str(total_merchant_earned),
            'currency': 'LRD',
            'settlement_summary': {
                'total_batches': settled_agg['batch_count'] or 0,
                'total_settled_amount': str(settled_agg['total_settled'] or Decimal('0.00')),
                'unsettled_eligible_count': unsettled_eligible_qs.count(),
                'unsettled_eligible_amount': str(unsettled_eligible_amount),
            },
            'charts': {
                'transactions_by_status': status_breakdown,
                'transactions_by_category': category_breakdown,
                'daily_volume': daily_volume,
                'merchant_volume': merchant_volume,
            },
        })


class AdminCustomerListView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        customers = Customer.objects.select_related('wallet').all()
        return Response(CustomerSerializer(customers, many=True).data)


class AdminMerchantListView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        merchants = Merchant.objects.all().order_by('id')
        return Response(MerchantSerializer(merchants, many=True).data)


class AdminTransactionListView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        qs = (
            Transaction.objects.select_related(
                'customer', 'merchant', 'settlement_link__settlement_batch'
            )
            .all()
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
                | Q(merchant__name__icontains=search)
                | Q(merchant__merchant_id__icontains=search)
            )

        paginator = PageNumberPagination()
        paginator.page_size = int(request.query_params.get('page_size', 10))
        page = paginator.paginate_queryset(qs, request)
        return paginator.get_paginated_response(TransactionSerializer(page, many=True).data)


class AdminTransactionDetailView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request, transaction_id):
        txn = (
            Transaction.objects.select_related(
                'customer', 'merchant', 'settlement_link__settlement_batch'
            )
            .filter(transaction_id=transaction_id)
            .first()
        )
        if not txn:
            return Response({'detail': 'Transaction not found.'}, status=status.HTTP_404_NOT_FOUND)

        entries = LedgerEntry.objects.filter(transaction=txn).order_by('id')
        data = TransactionSerializer(txn).data
        data['ledger_entries'] = LedgerEntrySerializer(entries, many=True).data
        return Response(data)


class AdminSimulateSuccessView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request, transaction_id):
        txn = simulate_payment_success(transaction_id)
        entries = LedgerEntry.objects.filter(transaction=txn).order_by('id')
        data = TransactionSerializer(txn).data
        data['ledger_entries'] = LedgerEntrySerializer(entries, many=True).data
        return Response(data, status=status.HTTP_200_OK)


class AdminSimulateFailureView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request, transaction_id):
        reason = request.data.get('reason', 'Simulated provider callback failure')
        txn = simulate_payment_failure(transaction_id, reason=reason)
        return Response(TransactionSerializer(txn).data, status=status.HTTP_200_OK)

