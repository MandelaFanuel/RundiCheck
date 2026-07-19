from django.urls import path, include
from rest_framework.routers import DefaultRouter
from apps.attendance.views import AttendanceRecordViewSet, LeaveRequestViewSet

router = DefaultRouter()
router.register(r'leave-requests', LeaveRequestViewSet, basename='leave-requests')
router.register(r'', AttendanceRecordViewSet, basename='attendance')

urlpatterns = [
    path('', include(router.urls)),
]
