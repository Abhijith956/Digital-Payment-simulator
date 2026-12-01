from django.urls import path
from .views import (
    CustomerDashboardView,
    CustomerInitiatePaymentView,
    CustomerMerchantListView,
    CustomerTransactionDetailView,
    CustomerTransactionListView,
    CustomerWalletView,
)

urlpatterns = [
    path('dashboard/', CustomerDashboardView.as_view(), name='customer-dashboard'),
    path('wallet/', CustomerWalletView.as_view(), name='customer-wallet'),
    path('merchants/', CustomerMerchantListView.as_view(), name='customer-merchants'),
    path('payments/initiate/', CustomerInitiatePaymentView.as_view(), name='customer-initiate-payment'),
    path('transactions/', CustomerTransactionListView.as_view(), name='customer-transactions'),
    path('transactions/<str:transaction_id>/', CustomerTransactionDetailView.as_view(), name='customer-transaction-detail'),
]

