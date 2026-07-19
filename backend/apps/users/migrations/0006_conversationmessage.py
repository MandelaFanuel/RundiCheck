from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('attendance', '0006_dailyworkshift_schedule_overridden_at_and_more'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ('users', '0005_alter_notification_event_type_pushsubscription'),
    ]

    operations = [
        migrations.CreateModel(
            name='ConversationMessage',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('body', models.TextField()),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('leave_request', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.CASCADE, related_name='conversation_messages', to='attendance.leaverequest')),
                ('sender', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='conversation_messages', to=settings.AUTH_USER_MODEL)),
                ('warning', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.CASCADE, related_name='conversation_messages', to='users.employeewarning')),
            ],
            options={
                'verbose_name': 'Message de conversation',
                'verbose_name_plural': 'Messages de conversation',
                'db_table': 'conversation_messages',
                'ordering': ['created_at'],
            },
        ),
        migrations.AlterField(
            model_name='notification',
            name='event_type',
            field=models.CharField(choices=[('employee_registered', 'Employé inscrit'), ('attendance_updated', 'Pointage mis à jour'), ('check_out', 'Départ pointé'), ('warning_created', 'Avertissement créé'), ('warning_response', 'Réponse avertissement'), ('leave_created', 'Demande de congé'), ('leave_approved', 'Congé approuvé'), ('leave_rejected', 'Congé refusé'), ('chat_message', 'Message de conversation'), ('shift_schedule_updated', 'Horaire modifié')], max_length=40),
        ),
    ]
