from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer


def broadcast_event(event_type, payload=None, user_ids=None):
    channel_layer = get_channel_layer()
    if not channel_layer:
        return

    message = {
        'type': 'rundicheck.event',
        'event_type': event_type,
        'payload': payload or {},
        'user_ids': list(user_ids or []),
    }
    async_to_sync(channel_layer.group_send)('rundicheck', message)
