from decimal import Decimal
from django.db.models import Q, Sum
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from config.permissions import IsAdminRole
from .models import LedgerEntry
from .serializers import LedgerEntrySerializer


def _compute_ledger_balance():
    agg = LedgerEntry.objects.aggregate(
        total_debits=Sum('debit_amount'),
        total_credits=Sum('credit_amount'),
    )
    total_debits = agg['total_debits'] or Decimal('0.00')
    total_credits = agg['total_credits'] or Decimal('0.00')
    is_balanced = total_debits == total_credits
    return {
        'total_debits': str(total_debits),
        'total_credits': str(total_credits),
        'difference': str(total_debits - total_credits),
        'status': 'BALANCED' if is_balanced else 'UNBALANCED',
        'entry_count': LedgerEntry.objects.count(),
    }


class AdminLedgerListView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        qs = LedgerEntry.objects.select_related('transaction').all()

        search = request.query_params.get('search')
        if search:
            qs = qs.filter(
                Q(entry_id__icontains=search)
                | Q(transaction__transaction_id__icontains=search)
                | Q(account__icontains=search)
                | Q(description__icontains=search)
            )

        paginator = PageNumberPagination()
        paginator.page_size = int(request.query_params.get('page_size', 20))
        page = paginator.paginate_queryset(qs, request)
        response = paginator.get_paginated_response(LedgerEntrySerializer(page, many=True).data)
        response.data['ledger_summary'] = _compute_ledger_balance()
        return response


class AdminLedgerValidateView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        return Response(_compute_ledger_balance())

