import json
import logging

from django.conf import settings

from apps.users.models import PushSubscription

try:
    from pywebpush import WebPushException, webpush
except ImportError:  # pragma: no cover - optional production dependency.
    WebPushException = None
    webpush = None

logger = logging.getLogger(__name__)


def send_push_to_users(users, *, title, message='', payload=None):
    if not webpush or not settings.WEB_PUSH_VAPID_PUBLIC_KEY or not settings.WEB_PUSH_VAPID_PRIVATE_KEY:
        return

    user_ids = [user.id for user in users if user]
    subscriptions = PushSubscription.objects.filter(user_id__in=user_ids, is_active=True)
    data = json.dumps({
        'title': title,
        'body': message,
        'payload': payload or {},
    })

    for subscription in subscriptions:
        try:
            webpush(
                subscription_info={
                    'endpoint': subscription.endpoint,
                    'keys': {
                        'p256dh': subscription.p256dh,
                        'auth': subscription.auth,
                    },
                },
                data=data,
                vapid_private_key=settings.WEB_PUSH_VAPID_PRIVATE_KEY,
                vapid_claims={'sub': settings.WEB_PUSH_VAPID_SUBJECT},
            )
        except WebPushException as exc:
            if exc.response is not None and exc.response.status_code in {404, 410}:
                subscription.is_active = False
                subscription.save(update_fields=['is_active', 'updated_at'])
            else:
                logger.warning('Web push delivery failed for subscription %s: %s', subscription.id, exc)
        except Exception:
            logger.warning('Web push delivery skipped because VAPID or subscription data is invalid.')
