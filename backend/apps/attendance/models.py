from django.db import models
from apps.users.models import User

class DailyWorkShift(models.Model):
    date = models.DateField(unique=True)
    scheduled_start_time = models.TimeField(default='09:00')
    schedule_overridden_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        related_name='scheduled_work_shifts',
        null=True,
        blank=True,
    )
    schedule_overridden_at = models.DateTimeField(null=True, blank=True)
    started_at = models.DateTimeField(null=True, blank=True)
    started_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        related_name='started_work_shifts',
        null=True,
        blank=True,
    )
    closed_at = models.DateTimeField(null=True, blank=True)
    closed_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        related_name='closed_work_shifts',
        null=True,
        blank=True,
    )
    is_closed = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'daily_work_shifts'
        verbose_name = "Shift quotidien"
        verbose_name_plural = "Shifts quotidiens"
        ordering = ['-date']

    def __str__(self):
        state = 'fermé' if self.is_closed else 'ouvert'
        return f'{self.date} - {state}'

class AttendanceRecord(models.Model):
    STATUS_CHOICES = [
        ('present', 'Présent'),
        ('absent', 'Absent'),
        ('late', 'En retard'),
        ('on_leave', 'En congé'),
    ]
    
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='attendance_records')
    date = models.DateField()
    check_in_time = models.DateTimeField(null=True, blank=True)
    check_out_time = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='present')
    late_minutes = models.PositiveIntegerField(default=0)
    working_hours = models.FloatField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        db_table = 'attendance_records'
        verbose_name = "Pointage"
        verbose_name_plural = "Pointages"
        unique_together = ('user', 'date')
    
    def __str__(self):
        return f'{self.user.username} - {self.date} - {self.status}'

class LeaveRequest(models.Model):
    STATUS_CHOICES = [
        ('pending', 'En attente'),
        ('approved', 'Approuvé'),
        ('rejected', 'Rejeté'),
    ]
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='leave_requests')
    request_date = models.DateField(auto_now_add=True)
    start_date = models.DateField()
    end_date = models.DateField()
    reason = models.TextField(blank=True, null=True)
    rejection_reason = models.TextField(blank=True, null=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    approved_by = models.ForeignKey(User, on_delete=models.SET_NULL, related_name='approved_leave_requests', null=True, blank=True)
