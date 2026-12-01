from django.urls import path
from .views import AdminReconciliationListView, AdminRunReconciliationView

urlpatterns = [
    path('', AdminReconciliationListView.as_view(), name='admin-reconciliation-list'),
    path('run/', AdminRunReconciliationView.as_view(), name='admin-reconciliation-run'),
]

