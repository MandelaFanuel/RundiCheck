from rest_framework import serializers
from apps.attendance.models import AttendanceRecord, DailyWorkShift, LeaveRequest
from apps.users.serializers import UserSerializer

class AttendanceRecordSerializer(serializers.ModelSerializer):
    username = serializers.CharField(source='user.username', read_only=True)
    first_name = serializers.CharField(source='user.first_name', read_only=True)
    last_name = serializers.CharField(source='user.last_name', read_only=True)
    profile_photo_url = serializers.SerializerMethodField()
    full_name = serializers.SerializerMethodField()
    
    class Meta:
        model = AttendanceRecord
        fields = ['id', 'user', 'username', 'first_name', 'last_name', 'full_name', 'profile_photo_url',
                  'date', 'check_in_time', 'check_out_time', 'status', 'late_minutes', 'working_hours',
                  'created_at', 'updated_at']
        read_only_fields = [
            'id', 'user', 'username', 'first_name', 'last_name', 'full_name',
            'profile_photo_url', 'created_at', 'updated_at',
        ]
    
    def get_full_name(self, obj):
        return f"{obj.user.first_name} {obj.user.last_name}".strip()

    def get_profile_photo_url(self, obj):
        if not obj.user.profile_photo:
            return None
        request = self.context.get('request')
        if request:
            return request.build_absolute_uri(obj.user.profile_photo.url)
        return obj.user.profile_photo.url

class LeaveRequestSerializer(serializers.ModelSerializer):
    user = serializers.PrimaryKeyRelatedField(read_only=True)
    approved_by = serializers.PrimaryKeyRelatedField(read_only=True)
    user_name = serializers.SerializerMethodField()

    class Meta:
        model = LeaveRequest
        fields = [
            'id', 'user', 'user_name', 'request_date', 'start_date', 'end_date',
            'reason', 'rejection_reason', 'status', 'approved_by',
        ]
        read_only_fields = ['id', 'request_date', 'approved_by']

    def get_user_name(self, obj):
        return f"{obj.user.first_name} {obj.user.last_name}".strip() or obj.user.username


class DailyWorkShiftSerializer(serializers.ModelSerializer):
    started_by_name = serializers.SerializerMethodField()
    closed_by_name = serializers.SerializerMethodField()

    class Meta:
        model = DailyWorkShift
        fields = [
            'id', 'date', 'scheduled_start_time', 'schedule_overridden_by', 'schedule_overridden_at',
            'started_at', 'started_by', 'started_by_name',
            'closed_at', 'closed_by', 'closed_by_name', 'is_closed',
            'created_at', 'updated_at',
        ]
        read_only_fields = fields

    def get_started_by_name(self, obj):
        if not obj.started_by:
            return None
        return f"{obj.started_by.first_name} {obj.started_by.last_name}".strip() or obj.started_by.username

    def get_closed_by_name(self, obj):
        if not obj.closed_by:
            return None
        return f"{obj.closed_by.first_name} {obj.closed_by.last_name}".strip() or obj.closed_by.username
