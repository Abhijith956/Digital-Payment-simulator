from django.urls import path
from .views import (
    MerchantDashboardView,
    MerchantIncomingPaymentsView,
    MerchantPayableBalanceView,
    MerchantSettlementHistoryView,
)

urlpatterns = [
    path('dashboard/', MerchantDashboardView.as_view(), name='merchant-dashboard'),
    path('payments/', MerchantIncomingPaymentsView.as_view(), name='merchant-payments'),
    path('balance/', MerchantPayableBalanceView.as_view(), name='merchant-balance'),
    path('settlements/', MerchantSettlementHistoryView.as_view(), name='merchant-settlements'),
]

