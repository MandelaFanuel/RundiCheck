from django.urls import path, include
from rest_framework.routers import DefaultRouter
from apps.users.views import NotificationViewSet, UserViewSet

router = DefaultRouter()
router.register(r'notifications', NotificationViewSet, basename='notification')
router.register(r'', UserViewSet, basename='user')

urlpatterns = [
    path('', include(router.urls)),
]
