from django.urls import path
from .views import (
    AdminCustomerListView,
    AdminDashboardView,
    AdminMerchantListView,
    AdminSimulateFailureView,
    AdminSimulateSuccessView,
    AdminTransactionDetailView,
    AdminTransactionListView,
)

urlpatterns = [
    path('dashboard/', AdminDashboardView.as_view(), name='admin-dashboard'),
    path('customers/', AdminCustomerListView.as_view(), name='admin-customers'),
    path('merchants/', AdminMerchantListView.as_view(), name='admin-merchants'),
    path('transactions/', AdminTransactionListView.as_view(), name='admin-transactions'),
    path('transactions/<str:transaction_id>/', AdminTransactionDetailView.as_view(), name='admin-transaction-detail'),
    path('transactions/<str:transaction_id>/simulate-success/', AdminSimulateSuccessView.as_view(), name='admin-simulate-success'),
    path('transactions/<str:transaction_id>/simulate-failure/', AdminSimulateFailureView.as_view(), name='admin-simulate-failure'),
]

