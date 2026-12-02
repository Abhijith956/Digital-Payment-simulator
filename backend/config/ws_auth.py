from urllib.parse import parse_qs
from channels.db import database_sync_to_async
from django.contrib.auth import get_user_model
from django.contrib.auth.models import AnonymousUser
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.tokens import AccessToken

from accounts.ws_tickets import consume_ws_ticket
from config.events import ADMIN_GROUP, customer_group, merchant_group

User = get_user_model()


@database_sync_to_async
def _resolve_user_and_group_from_id(user_id):
    user = (
        User.objects.select_related('customer_profile', 'merchant_profile')
        .filter(id=user_id, is_active=True)
        .first()
    )
    if not user:
        return AnonymousUser(), None

    if user.role == User.ROLE_CUSTOMER:
        customer = getattr(user, 'customer_profile', None)
        if not customer:
            return AnonymousUser(), None
        return user, customer_group(customer.id)

    if user.role == User.ROLE_MERCHANT:
        merchant = getattr(user, 'merchant_profile', None)
        if not merchant:
            return AnonymousUser(), None
        return user, merchant_group(merchant.id)

    if user.role == User.ROLE_ADMIN:
        return user, ADMIN_GROUP

    return AnonymousUser(), None


def _extract_bearer_token(scope):
    for name, value in scope.get('headers', []):
        if name.lower() == b'authorization':
            try:
                decoded = value.decode('utf-8')
            except UnicodeDecodeError:
                return None
            if decoded.startswith('Bearer '):
                return decoded[7:].strip()
    return None


class WebSocketJWTAuthMiddleware:
    """
    Authenticate WebSocket connections using a short-lived single-use ticket
    (?ticket=...) or an Authorization: Bearer <jwt> header.
    Role and group membership are always derived from the authenticated backend User.
    """

    def __init__(self, inner):
        self.inner = inner

    async def __call__(self, scope, receive, send):
        query_string = scope.get('query_string', b'').decode('utf-8', errors='ignore')
        params = parse_qs(query_string)
        ticket = params.get('ticket', [None])[0]

        user_id = None
        if ticket:
            user_id = consume_ws_ticket(ticket)
        else:
            bearer = _extract_bearer_token(scope)
            if bearer:
                try:
                    token = AccessToken(bearer)
                    user_id = int(token['user_id'])
                except (InvalidToken, TokenError, KeyError, ValueError, TypeError):
                    user_id = None

        if user_id:
            user, ws_group = await _resolve_user_and_group_from_id(user_id)
        else:
            user, ws_group = AnonymousUser(), None

        scope['user'] = user
        scope['ws_group'] = ws_group
        return await self.inner(scope, receive, send)

