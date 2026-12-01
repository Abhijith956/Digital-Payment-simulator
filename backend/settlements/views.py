from collections import defaultdict
from decimal import Decimal
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from config.permissions import IsAdminRole
from transactions.models import Transaction
from .models import SettlementBatch
from .serializers import SettlementBatchSerializer
from .services import create_settlement_batches


class AdminSettlementListView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        batches = (
            SettlementBatch.objects.select_related('merchant')
            .prefetch_related('settlement_transactions__transaction__customer')
            .all()
        )
        eligible_txns = (
            Transaction.objects.filter(
                status=Transaction.STATUS_LEDGER_POSTED,
                settlement_link__isnull=True,
            )
            .select_related('merchant')
            .order_by('id')
        )

        eligible_by_merchant = defaultdict(lambda: {'count': 0, 'amount': Decimal('0.00'), 'merchant_name': '', 'merchant_id': ''})
        for t in eligible_txns:
            bucket = eligible_by_merchant[t.merchant.merchant_id]
            bucket['merchant_id'] = t.merchant.merchant_id
            bucket['merchant_name'] = t.merchant.name
            bucket['count'] += 1
            bucket['amount'] += t.amount

        eligible_summary = [
            {
                'merchant_id': v['merchant_id'],
                'merchant_name': v['merchant_name'],
                'transaction_count': v['count'],
                'eligible_amount': str(v['amount']),
            }
            for v in eligible_by_merchant.values()
        ]

        return Response({
            'batches': SettlementBatchSerializer(batches, many=True).data,
            'eligible_summary': eligible_summary,
            'total_eligible_transactions': eligible_txns.count(),
            'total_eligible_amount': str(sum((t.amount for t in eligible_txns), Decimal('0.00'))),
        })


class AdminCreateSettlementBatchView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request):
        merchant_id = request.data.get('merchant_id') or None
        batches = create_settlement_batches(merchant_identifier=merchant_id)
        return Response(
            {
                'detail': f'Created {len(batches)} simulated settlement batch(es).',
                'batches': SettlementBatchSerializer(batches, many=True).data,
            },
            status=status.HTTP_201_CREATED,
        )

