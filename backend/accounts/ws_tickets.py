import uuid
from django.core.cache import cache
from django.core.signing import BadSignature, SignatureExpired, TimestampSigner

TICKET_TTL_SECONDS = 30
_signer = TimestampSigner(salt='ws-auth-ticket')


def issue_ws_ticket(user_id):
    """Issue a single-use, short-lived signed WebSocket ticket for an authenticated user."""
    nonce = uuid.uuid4().hex
    cache_key = f"ws_ticket:{nonce}"
    cache.set(cache_key, str(user_id), timeout=TICKET_TTL_SECONDS)
    return _signer.sign(f"{user_id}:{nonce}")


def consume_ws_ticket(ticket):
    """Validate and consume a single-use WebSocket ticket. Returns user_id (int) or None."""
    if not ticket:
        return None
    try:
        unsigned = _signer.unsign(ticket, max_age=TICKET_TTL_SECONDS)
        user_id_str, nonce = unsigned.split(':', 1)
    except (BadSignature, SignatureExpired, ValueError):
        return None

    cache_key = f"ws_ticket:{nonce}"
    stored_user_id = cache.get(cache_key)
    if stored_user_id != user_id_str:
        return None

    # Enforce single-use ticket consumption
    cache.delete(cache_key)
    try:
        return int(user_id_str)
    except ValueError:
        return None

