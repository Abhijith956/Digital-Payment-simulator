from django.urls import path
from .views import AdminCreateSettlementBatchView, AdminSettlementListView

urlpatterns = [
    path('', AdminSettlementListView.as_view(), name='admin-settlements'),
    path('create-batch/', AdminCreateSettlementBatchView.as_view(), name='admin-create-settlement-batch'),
]

