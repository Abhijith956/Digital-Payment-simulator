from django.db.models import Q
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from config.permissions import IsCustomer
from merchants.models import Merchant
from merchants.serializers import MerchantOptionSerializer
from transactions.models import Transaction
from transactions.serializers import InitiatePaymentSerializer, TransactionSerializer
from transactions.services import initiate_customer_payment


class CustomerDashboardView(APIView):
    permission_classes = [IsCustomer]

    def get(self, request):
        customer = request.user.customer_profile
        wallet = customer.wallet
        txns = Transaction.objects.filter(customer=customer).select_related('merchant', 'settlement_link__settlement_batch')

        total_transactions = txns.count()
        successful_payments = txns.filter(status=Transaction.STATUS_LEDGER_POSTED).count()
        pending_payments = txns.filter(status=Transaction.STATUS_PENDING).count()
        failed_payments = txns.filter(status=Transaction.STATUS_FAILED).count()
        recent_transactions = TransactionSerializer(txns[:5], many=True).data

        return Response({
            'customer_name': customer.name,
            'mobile': customer.mobile,
            'wallet_id': wallet.wallet_id,
            'balance': str(wallet.balance),
            'currency': wallet.currency,
            'total_transactions': total_transactions,
            'successful_payments': successful_payments,
            'pending_payments': pending_payments,
            'failed_payments': failed_payments,
            'recent_transactions': recent_transactions,
        })


class CustomerWalletView(APIView):
    permission_classes = [IsCustomer]

    def get(self, request):
        customer = request.user.customer_profile
        wallet = customer.wallet
        return Response({
            'wallet_id': wallet.wallet_id,
            'balance': str(wallet.balance),
            'currency': wallet.currency,
            'customer_name': customer.name,
            'mobile': customer.mobile,
            'updated_at': wallet.updated_at,
        })


class CustomerMerchantListView(APIView):
    permission_classes = [IsCustomer]

    def get(self, request):
        merchants = Merchant.objects.filter(pos_status=Merchant.POS_ACTIVE).order_by('id')
        return Response(MerchantOptionSerializer(merchants, many=True).data)


class CustomerInitiatePaymentView(APIView):
    permission_classes = [IsCustomer]

    def post(self, request):
        serializer = InitiatePaymentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        customer = request.user.customer_profile

        txn = initiate_customer_payment(
            customer=customer,
            merchant=serializer.validated_data['merchant'],
            amount=serializer.validated_data['amount'],
            category=serializer.validated_data['category'],
        )
        return Response(TransactionSerializer(txn).data, status=status.HTTP_201_CREATED)


class CustomerTransactionListView(APIView):
    permission_classes = [IsCustomer]

    def get(self, request):
        customer = request.user.customer_profile
        qs = (
            Transaction.objects.filter(customer=customer)
            .select_related('merchant', 'customer', 'settlement_link__settlement_batch')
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
                Q(transaction_id__icontains=search) | Q(merchant__name__icontains=search)
            )

        paginator = PageNumberPagination()
        paginator.page_size = int(request.query_params.get('page_size', 10))
        page = paginator.paginate_queryset(qs, request)
        serializer = TransactionSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class CustomerTransactionDetailView(APIView):
    permission_classes = [IsCustomer]

    def get(self, request, transaction_id):
        customer = request.user.customer_profile
        txn = (
            Transaction.objects.filter(customer=customer, transaction_id=transaction_id)
            .select_related('merchant', 'customer', 'settlement_link__settlement_batch')
            .first()
        )
        if not txn:
            return Response({'detail': 'Transaction not found.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(TransactionSerializer(txn).data)

