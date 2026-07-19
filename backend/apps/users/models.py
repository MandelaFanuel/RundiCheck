from django.db import models
from django.contrib.auth.models import AbstractUser

class User(AbstractUser):
    EMPLOYEE_TYPE_CHOICES = [
        ('internal', 'Interne'),
        ('external', 'Externe'),
    ]

    position = models.CharField(max_length=100, blank=True, null=True)
    department = models.CharField(max_length=100, blank=True, null=True)
    phone_number = models.CharField(max_length=20, blank=True, null=True)
    employee_type = models.CharField(max_length=20, choices=EMPLOYEE_TYPE_CHOICES, default='internal')
    profile_photo = models.ImageField(upload_to='employees/photos/', blank=True, null=True)
    
    class Meta:
        db_table = 'users'
        verbose_name = 'Utilisateur'
        verbose_name_plural = 'Utilisateurs'
    
    def __str__(self):
        return f"{self.first_name} {self.last_name}" if self.first_name else self.username


class EmployeeWarning(models.Model):
    employee = models.ForeignKey(User, on_delete=models.CASCADE, related_name='warnings')
    author = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='issued_warnings')
    subject = models.CharField(max_length=180)
    message = models.TextField()
    response = models.TextField(blank=True, null=True)
    responded_at = models.DateTimeField(blank=True, null=True)
    emailed = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'employee_warnings'
        ordering = ['-created_at']
        verbose_name = 'Avertissement'
        verbose_name_plural = 'Avertissements'

    def __str__(self):
        return f"{self.employee} - {self.subject}"


class ConversationMessage(models.Model):
    warning = models.ForeignKey(
        EmployeeWarning,
        on_delete=models.CASCADE,
        related_name='conversation_messages',
        null=True,
        blank=True,
    )
    leave_request = models.ForeignKey(
        'attendance.LeaveRequest',
        on_delete=models.CASCADE,
        related_name='conversation_messages',
        null=True,
        blank=True,
    )
    sender = models.ForeignKey(User, on_delete=models.CASCADE, related_name='conversation_messages')
    body = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'conversation_messages'
        ordering = ['created_at']
        verbose_name = 'Message de conversation'
        verbose_name_plural = 'Messages de conversation'

    def __str__(self):
        target = self.warning_id or self.leave_request_id
        return f'{self.sender} -> {target}'


class Notification(models.Model):
    EVENT_CHOICES = [
        ('employee_registered', 'Employé inscrit'),
        ('attendance_updated', 'Pointage mis à jour'),
        ('check_out', 'Départ pointé'),
        ('warning_created', 'Avertissement créé'),
        ('warning_response', 'Réponse avertissement'),
        ('leave_created', 'Demande de congé'),
        ('leave_approved', 'Congé approuvé'),
        ('leave_rejected', 'Congé refusé'),
        ('chat_message', 'Message de conversation'),
        ('shift_schedule_updated', 'Horaire modifié'),
    ]

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='notifications')
    actor = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='notifications_sent')
    event_type = models.CharField(max_length=40, choices=EVENT_CHOICES)
    title = models.CharField(max_length=180)
    message = models.TextField(blank=True)
    payload = models.JSONField(default=dict, blank=True)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'notifications'
        ordering = ['-created_at']
        verbose_name = 'Notification'
        verbose_name_plural = 'Notifications'

    def __str__(self):
        return f"{self.user} - {self.title}"


class PushSubscription(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='push_subscriptions')
    endpoint = models.URLField(max_length=1000, unique=True)
    p256dh = models.CharField(max_length=255)
    auth = models.CharField(max_length=255)
    user_agent = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = 'push_subscriptions'
        verbose_name = 'Abonnement push'
        verbose_name_plural = 'Abonnements push'

    def __str__(self):
        return f'{self.user} - {self.endpoint[:40]}'
