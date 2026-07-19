from django.contrib import admin
from apps.attendance.models import AttendanceRecord, DailyWorkShift, LeaveRequest

@admin.register(AttendanceRecord)
class AttendanceRecordAdmin(admin.ModelAdmin):
    list_display = ('user', 'date', 'check_in_time', 'check_out_time', 'status', 'late_minutes', 'working_hours')
    list_filter = ('status', 'date')
    search_fields = ('user__username', 'user__first_name', 'user__last_name')


@admin.register(LeaveRequest)
class LeaveRequestAdmin(admin.ModelAdmin):
    list_display = ('user', 'start_date', 'end_date', 'status', 'approved_by')
    list_filter = ('status', 'start_date', 'end_date')
    search_fields = ('user__username', 'user__first_name', 'user__last_name', 'reason')


@admin.register(DailyWorkShift)
class DailyWorkShiftAdmin(admin.ModelAdmin):
    list_display = ('date', 'is_closed', 'started_at', 'started_by', 'closed_at', 'closed_by')
    list_filter = ('is_closed', 'date')
    search_fields = ('started_by__username', 'closed_by__username')


admin.site.site_header = 'RundiCheck Administration'
admin.site.site_title = 'RundiCheck Admin'
admin.site.index_title = 'Gestion RundiCheck'
