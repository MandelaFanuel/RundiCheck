from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from apps.users.models import EmployeeWarning, Notification, PushSubscription, User

@admin.register(User)
class CustomUserAdmin(UserAdmin):
    list_display = ('username', 'email', 'first_name', 'last_name', 'position', 'employee_type', 'is_active', 'is_staff')
    list_filter = ('employee_type', 'is_staff', 'is_active', 'position')
    fieldsets = UserAdmin.fieldsets + (
        ('Informations professionnelles', {'fields': ('position', 'department', 'phone_number', 'employee_type', 'profile_photo')}),
    )


@admin.register(EmployeeWarning)
class EmployeeWarningAdmin(admin.ModelAdmin):
    list_display = ('employee', 'subject', 'emailed', 'responded_at', 'created_at')
    list_filter = ('emailed', 'responded_at', 'created_at')
    search_fields = ('employee__username', 'employee__email', 'subject', 'message', 'response')


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ('user', 'event_type', 'title', 'is_read', 'created_at')
    list_filter = ('event_type', 'is_read', 'created_at')
    search_fields = ('user__username', 'user__email', 'title', 'message')


@admin.register(PushSubscription)
class PushSubscriptionAdmin(admin.ModelAdmin):
    list_display = ('user', 'is_active', 'updated_at')
    list_filter = ('is_active', 'created_at')
    search_fields = ('user__username', 'user__email', 'endpoint')
