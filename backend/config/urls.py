from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path('django-admin/', admin.site.urls),
    path('api/auth/', include('accounts.urls')),
    path('api/customer/', include('customers.urls')),
    path('api/merchant/', include('merchants.urls')),
    path('api/admin/', include('transactions.urls')),
    path('api/admin/ledger/', include('ledger.urls')),
    path('api/admin/settlements/', include('settlements.urls')),
    path('api/admin/reconciliation/', include('reconciliation.urls')),
]

