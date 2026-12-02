from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.utils import timezone


def customer_group(customer_id):
    return f"customer_{customer_id}"


def merchant_group(merchant_id):
    return f"merchant_{merchant_id}"


ADMIN_GROUP = "admin_operations"


def publish_event(group_name, event_name, data=None):
    """
    Publish an event to a Channels group via the configured channel layer.
    Intended to be called inside django.db.transaction.on_commit().
    """
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return

    payload = {
        'event': event_name,
        'data': data or {},
        'timestamp': timezone.now().isoformat(),
    }
    async_to_sync(channel_layer.group_send)(
        group_name,
        {
            'type': 'wallet.event',
            'payload': payload,
        },
    )

