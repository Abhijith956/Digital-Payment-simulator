from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from config.permissions import IsAdminRole
from .models import Reconciliation
from .serializers import ReconciliationSerializer
from .services import run_reconciliation


class AdminReconciliationListView(APIView):
    permission_classes = [IsAdminRole]

    def get(self, request):
        records = Reconciliation.objects.all()
        return Response(ReconciliationSerializer(records, many=True).data)


class AdminRunReconciliationView(APIView):
    permission_classes = [IsAdminRole]

    def post(self, request):
        record = run_reconciliation()
        return Response(ReconciliationSerializer(record).data, status=status.HTTP_201_CREATED)

