from django.urls import path

from apps.users.consumers import RundiCheckConsumer

websocket_urlpatterns = [
    path('ws/realtime/', RundiCheckConsumer.as_asgi()),
]
