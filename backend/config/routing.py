from django.urls import re_path
from .consumers import WalletEventsConsumer

websocket_urlpatterns = [
    re_path(r'^ws/events/$', WalletEventsConsumer.as_asgi()),
]

