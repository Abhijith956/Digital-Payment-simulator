from django.urls import path
from .views import CurrentUserView, LoginView, LogoutView, RefreshTokenView, WebSocketTicketView

urlpatterns = [
    path('login/', LoginView.as_view(), name='auth-login'),
    path('refresh/', RefreshTokenView.as_view(), name='auth-refresh'),
    path('logout/', LogoutView.as_view(), name='auth-logout'),
    path('me/', CurrentUserView.as_view(), name='auth-me'),
    path('ws-ticket/', WebSocketTicketView.as_view(), name='auth-ws-ticket'),
]

