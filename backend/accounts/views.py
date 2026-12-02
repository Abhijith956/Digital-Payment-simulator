from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView

from .serializers import LoginSerializer, UserSerializer
from .ws_tickets import TICKET_TTL_SECONDS, issue_ws_ticket


class LoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data['user']
        refresh = RefreshToken.for_user(user)
        return Response(
            {
                'access': str(refresh.access_token),
                'refresh': str(refresh),
                'user': UserSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        return Response({'detail': 'Logged out successfully.'}, status=status.HTTP_200_OK)


class CurrentUserView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(UserSerializer(request.user).data, status=status.HTTP_200_OK)


class RefreshTokenView(TokenRefreshView):
    permission_classes = [AllowAny]


class WebSocketTicketView(APIView):
    """Issue a short-lived single-use ticket so browsers never put JWTs in WebSocket URLs."""
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not request.user.is_active:
            return Response(
                {'detail': 'Inactive user cannot open a WebSocket connection.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        ticket = issue_ws_ticket(request.user.id)
        return Response(
            {'ticket': ticket, 'expires_in': TICKET_TTL_SECONDS},
            status=status.HTTP_200_OK,
        )

