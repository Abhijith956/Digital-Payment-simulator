from django.urls import path
from .views import AdminLedgerListView, AdminLedgerValidateView

urlpatterns = [
    path('', AdminLedgerListView.as_view(), name='admin-ledger-list'),
    path('validate/', AdminLedgerValidateView.as_view(), name='admin-ledger-validate'),
]

