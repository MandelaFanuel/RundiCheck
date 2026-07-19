from rest_framework import viewsets, status, permissions
from rest_framework.decorators import action
from rest_framework.response import Response
from django.utils import timezone
from django.db.models import Count, Sum, Q
from datetime import date, datetime, time, timedelta
from apps.attendance.models import AttendanceRecord, DailyWorkShift, LeaveRequest
from apps.attendance.serializers import AttendanceRecordSerializer, DailyWorkShiftSerializer, LeaveRequestSerializer
from apps.users.models import ConversationMessage, User
from apps.users.realtime import broadcast_event
from apps.users.serializers import UserSerializer
from apps.users.serializers import ConversationMessageSerializer
from apps.users.views import notify_users

def employee_queryset():
    return User.objects.filter(is_active=True, is_staff=False, is_superuser=False)


class AttendanceRecordViewSet(viewsets.ModelViewSet):
    serializer_class = AttendanceRecordSerializer
    permission_classes = [permissions.IsAuthenticated]
    
    def get_queryset(self):
        user = self.request.user
        if user.is_staff or user.is_superuser:
            queryset = AttendanceRecord.objects.all()
        else:
            queryset = AttendanceRecord.objects.filter(user=user)

        selected_date = self._parse_date(self.request.query_params.get('date'))
        if selected_date:
            queryset = queryset.filter(date=selected_date)
        return queryset.order_by('-date', '-check_in_time', '-updated_at')
    
    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    def create(self, request, *args, **kwargs):
        return Response({
            'error': "La création directe d'un pointage est verrouillée. Utilisez le terminal de pointage."
        }, status=status.HTTP_405_METHOD_NOT_ALLOWED)

    def update(self, request, *args, **kwargs):
        return Response({
            'error': "Les historiques de pointage sont immuables et ne peuvent pas être modifiés."
        }, status=status.HTTP_405_METHOD_NOT_ALLOWED)

    def partial_update(self, request, *args, **kwargs):
        return self.update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        return Response({
            'error': "Les historiques de pointage sont immuables et ne peuvent pas être supprimés."
        }, status=status.HTTP_405_METHOD_NOT_ALLOWED)
    
    @action(detail=False, methods=['get'])
    def today(self, request):
        today = timezone.now().date()
        queryset = self.get_queryset().filter(date=today)
        serializer = self.get_serializer(queryset, many=True)
        return Response(serializer.data)

    @action(detail=False, methods=['get'], url_path='kiosk')
    def kiosk(self, request):
        selected_date = self._parse_date(request.query_params.get('date')) or timezone.now().date()
        employees = employee_queryset().order_by('first_name', 'last_name', 'username')
        records = AttendanceRecord.objects.filter(date=selected_date, user__in=employees)
        records_by_user = {record.user_id: record for record in records}

        return Response({
            'date': selected_date,
            'shift': self._shift_state(selected_date),
            'employees': [
                {
                    'employee': UserSerializer(employee, context={'request': request}).data,
                    'attendance': AttendanceRecordSerializer(records_by_user[employee.id], context={'request': request}).data
                    if employee.id in records_by_user else None,
                }
                for employee in employees
            ]
        })

    @action(detail=False, methods=['post'], url_path='mark-status')
    def mark_status(self, request):
        user_id = request.data.get('user_id')
        selected_date = self._parse_date(request.data.get('date')) or timezone.now().date()
        status_value = request.data.get('status')

        if selected_date != timezone.localdate():
            return Response({
                'error': "Les pointages historiques sont immuables. Seule la date du jour peut être pointée."
            }, status=status.HTTP_400_BAD_REQUEST)

        shift_state = self._shift_state(selected_date, create_if_auto=True)
        if shift_state['is_closed']:
            return Response({'error': 'Le travail global est terminé pour cette journée.'},
                            status=status.HTTP_423_LOCKED)
        if not shift_state['is_active']:
            return Response({'error': f"Le pointage n'est pas encore actif. Commencez le travail ou attendez {shift_state['scheduled_start_time']}."},
                            status=status.HTTP_423_LOCKED)

        if status_value not in {'present', 'late', 'absent'}:
            return Response({'error': 'Statut invalide'}, status=status.HTTP_400_BAD_REQUEST)

        if status_value == 'absent' and not (request.user.is_staff or request.user.is_superuser):
            return Response({'error': "Seul le secrétaire ou l'administrateur peut marquer une absence."},
                            status=status.HTTP_403_FORBIDDEN)

        try:
            employee = employee_queryset().get(pk=user_id)
        except User.DoesNotExist:
            return Response({'error': 'Employé introuvable'}, status=status.HTTP_404_NOT_FOUND)

        existing = AttendanceRecord.objects.filter(user=employee, date=selected_date).first()
        if existing and existing.status in {'present', 'late', 'absent'}:
            return Response({
                'error': 'Ce pointage est déjà verrouillé pour cette date.',
                'locked_status': existing.status,
                'record': AttendanceRecordSerializer(existing, context={'request': request}).data,
            }, status=status.HTTP_409_CONFLICT)

        now = timezone.now()
        local_now = timezone.localtime(now)
        late_minutes = self._late_minutes_for(local_now, selected_date)
        if status_value == 'present' and late_minutes > 0:
            status_value = 'late'
        if status_value == 'late' and late_minutes == 0:
            status_value = 'present'

        defaults = {
            'status': status_value,
            'late_minutes': late_minutes if status_value == 'late' else 0,
        }

        if status_value in {'present', 'late'}:
            defaults['check_in_time'] = now
        else:
            defaults['check_in_time'] = None
            defaults['check_out_time'] = None
            defaults['working_hours'] = 0

        record, _ = AttendanceRecord.objects.update_or_create(
            user=employee,
            date=selected_date,
            defaults=defaults,
        )

        recipients = User.objects.filter(is_active=True).filter(is_staff=True) | User.objects.filter(is_active=True, is_superuser=True)
        notify_users(
            recipients.distinct(),
            actor=request.user,
            event_type='attendance_updated',
            title='Pointage mis à jour',
            message=f"{employee} est marqué {record.get_status_display()} pour le {selected_date}.",
            payload={'attendance_id': record.id, 'employee_id': employee.id, 'date': selected_date.isoformat()},
        )
        broadcast_event('attendance_updated', {'attendance_id': record.id, 'employee_id': employee.id, 'date': selected_date.isoformat()})

        serializer = self.get_serializer(record)
        return Response(serializer.data)

    @action(detail=False, methods=['get'])
    def stats(self, request):
        period = request.query_params.get('period', 'monthly')
        selected_date = self._parse_date(request.query_params.get('date'))
        if selected_date:
            start_date = selected_date
            end_date = selected_date
        else:
            start_date, end_date = self._get_period_bounds(period)

        employees = employee_queryset()
        if not (request.user.is_staff or request.user.is_superuser):
            employees = employees.filter(pk=request.user.pk)

        employee_count = employees.count()
        work_days = self._count_work_days(start_date, end_date)
        expected_total = max(employee_count * work_days, 1)

        records = AttendanceRecord.objects.filter(date__range=(start_date, end_date), user__in=employees)
        totals = records.aggregate(
            present=Count('id', filter=Q(status='present')),
            late=Count('id', filter=Q(status='late')),
            absent=Count('id', filter=Q(status='absent')),
            late_minutes=Sum('late_minutes'),
        )

        present_count = totals['present'] or 0
        late_count = totals['late'] or 0
        absent_count = totals['absent'] or 0
        late_minutes_total = totals['late_minutes'] or 0
        expected_minutes = expected_total * 8 * 60

        per_employee = []
        employee_records = records.values('user_id').annotate(
            present=Count('id', filter=Q(status='present')),
            late=Count('id', filter=Q(status='late')),
            absent=Count('id', filter=Q(status='absent')),
            late_minutes=Sum('late_minutes'),
        )
        employee_stats = {row['user_id']: row for row in employee_records}

        for employee in employees:
            row = employee_stats.get(employee.id, {})
            expected_employee_total = max(work_days, 1)
            employee_present = row.get('present') or 0
            employee_late = row.get('late') or 0
            employee_absent = row.get('absent') or 0
            per_employee.append({
                'id': employee.id,
                'full_name': f"{employee.first_name} {employee.last_name}".strip() or employee.username,
                'username': employee.username,
                'presence_rate': self._percent(employee_present + employee_late, expected_employee_total),
                'late_rate': self._percent(employee_late, expected_employee_total),
                'absence_rate': self._percent(employee_absent, expected_employee_total),
                'late_minutes': row.get('late_minutes') or 0,
            })

        feed_date = selected_date or timezone.now().date()
        latest_records = records.filter(date=feed_date).order_by('-updated_at')[:5]

        return Response({
            'period': period,
            'date': selected_date,
            'start_date': start_date,
            'end_date': end_date,
            'work_days': work_days,
            'employee_count': employee_count,
            'expected_total': expected_total,
            'presence_rate': self._percent(present_count + late_count, expected_total),
            'late_rate': self._percent(late_count, expected_total),
            'absence_rate': self._percent(absent_count, expected_total),
            'late_work_impact_rate': self._percent(late_minutes_total, expected_minutes),
            'late_minutes': late_minutes_total,
            'per_employee': per_employee,
            'latest_records': AttendanceRecordSerializer(latest_records, many=True, context={'request': request}).data,
            'shift': self._shift_state(feed_date),
        })

    @action(detail=False, methods=['get'], url_path='history')
    def history(self, request):
        selected_date = self._parse_date(request.query_params.get('date'))
        page = max(int(request.query_params.get('page') or 1), 1)
        page_size = min(max(int(request.query_params.get('page_size') or 5), 1), 50)

        queryset = self.get_queryset()
        if selected_date:
            queryset = queryset.filter(date=selected_date)

        total = queryset.count()
        start = (page - 1) * page_size
        end = start + page_size
        records = list(queryset[start:end])

        available_dates = list(
            self.get_queryset()
            .values_list('date', flat=True)
            .distinct()
            .order_by('-date')[:60]
        )

        return Response({
            'count': total,
            'page': page,
            'page_size': page_size,
            'total_pages': max((total + page_size - 1) // page_size, 1),
            'date': selected_date,
            'available_dates': available_dates,
            'results': AttendanceRecordSerializer(records, many=True, context={'request': request}).data,
        })

    @action(detail=False, methods=['get'], url_path='shift')
    def shift(self, request):
        selected_date = self._parse_date(request.query_params.get('date')) or timezone.localdate()
        return Response(self._shift_state(selected_date, include_record=True))

    @action(detail=False, methods=['post'], url_path='start-shift')
    def start_shift(self, request):
        if not (request.user.is_staff or request.user.is_superuser):
            return Response({'error': 'Permission denied'}, status=status.HTTP_403_FORBIDDEN)
        today = timezone.localdate()
        shift, _ = DailyWorkShift.objects.get_or_create(date=today)
        if shift.is_closed:
            return Response({'error': 'Le travail global est déjà terminé pour cette journée.'},
                            status=status.HTTP_423_LOCKED)
        if not shift.started_at:
            shift.started_at = timezone.now()
            shift.started_by = request.user
            shift.save(update_fields=['started_at', 'started_by', 'updated_at'])
        notify_users(
            User.objects.filter(is_active=True),
            actor=request.user,
            event_type='attendance_updated',
            title='Travail commencé',
            message='Le système de pointage du jour est actif.',
            payload={'date': today.isoformat()},
        )
        broadcast_event('shift_updated', {'date': today.isoformat(), 'is_active': True})
        return Response(self._shift_state(today, include_record=True))

    @action(detail=False, methods=['post'], url_path='schedule-shift')
    def schedule_shift(self, request):
        if not (request.user.is_staff or request.user.is_superuser):
            return Response({'error': 'Permission denied'}, status=status.HTTP_403_FORBIDDEN)

        selected_date = self._parse_date(request.data.get('date'))
        time_value = request.data.get('scheduled_start_time')
        if not selected_date or selected_date < timezone.localdate():
            return Response({'date': "La date doit être aujourd'hui ou une date future."},
                            status=status.HTTP_400_BAD_REQUEST)
        try:
            scheduled_start_time = time.fromisoformat(time_value)
        except (TypeError, ValueError):
            return Response({'scheduled_start_time': "Format attendu: HH:MM."},
                            status=status.HTTP_400_BAD_REQUEST)

        shift, _ = DailyWorkShift.objects.get_or_create(date=selected_date)
        if shift.is_closed:
            return Response({'error': 'Ce shift est déjà clôturé.'}, status=status.HTTP_423_LOCKED)

        shift.scheduled_start_time = scheduled_start_time
        shift.schedule_overridden_by = request.user
        shift.schedule_overridden_at = timezone.now()
        if shift.started_at and selected_date >= timezone.localdate():
            shift.started_at = None
            shift.started_by = None
        shift.save()

        title = 'Horaire de travail modifié'
        message = f"Le début du travail du {selected_date} est fixé à {scheduled_start_time.strftime('%H:%M')}."
        employees = employee_queryset()
        notification_payload = {
            'date': selected_date.isoformat(),
            'scheduled_start_time': scheduled_start_time.strftime('%H:%M'),
            'url': '/employee-dashboard',
        }
        notify_users(
            employees,
            actor=request.user,
            event_type='shift_schedule_updated',
            title=title,
            message=message,
            payload=notification_payload,
        )
        broadcast_event('shift_updated', {'date': selected_date.isoformat(), 'scheduled_start_time': scheduled_start_time.strftime('%H:%M')})
        return Response(self._shift_state(selected_date, include_record=True))

    @action(detail=False, methods=['post'], url_path='close-shift')
    def close_shift(self, request):
        if not (request.user.is_staff or request.user.is_superuser):
            return Response({'error': 'Permission denied'}, status=status.HTTP_403_FORBIDDEN)
        today = timezone.localdate()
        shift, _ = DailyWorkShift.objects.get_or_create(date=today)
        if not shift.started_at:
            shift.started_at = self._fallback_start_datetime(today)
            shift.started_by = request.user
        shift.is_closed = True
        shift.closed_at = timezone.now()
        shift.closed_by = request.user
        shift.save()
        notify_users(
            User.objects.filter(is_active=True),
            actor=request.user,
            event_type='attendance_updated',
            title='Travail terminé',
            message='Le travail global du jour est clôturé. Les activités sont figées.',
            payload={'date': today.isoformat()},
        )
        broadcast_event('shift_updated', {'date': today.isoformat(), 'is_closed': True})
        return Response(self._shift_state(today, include_record=True))
    
    @action(detail=False, methods=['post'])
    def check_in(self, request):
        today = timezone.now().date()
        shift_state = self._shift_state(today, create_if_auto=True)
        if shift_state['is_closed']:
            return Response({'error': 'Le travail global est clôturé pour cette journée.'},
                            status=status.HTTP_423_LOCKED)
        if not shift_state['is_active']:
            return Response({'error': f"Le pointage n'est pas encore actif. Commencez le travail ou attendez {shift_state['scheduled_start_time']}."},
                            status=status.HTTP_423_LOCKED)

        existing = AttendanceRecord.objects.filter(user=request.user, date=today).first()
        
        if existing and existing.check_in_time and not existing.check_out_time:
            return Response({'error': 'Vous avez déjà pointé votre arrivée'}, 
                          status=status.HTTP_400_BAD_REQUEST)
        
        now = timezone.now()
        local_now = timezone.localtime(now)
        late_minutes = self._late_minutes_for(local_now, today)
        status_value = 'late' if late_minutes > 0 else 'present'
        
        if existing:
            existing.check_in_time = now
            existing.check_out_time = None
            existing.working_hours = 0
            existing.status = status_value
            existing.late_minutes = late_minutes if status_value == 'late' else 0
            existing.save(update_fields=['check_in_time', 'check_out_time', 'working_hours', 'status', 'late_minutes', 'updated_at'])
            serializer = self.get_serializer(existing)
        else:
            serializer = self.get_serializer(data={
                'date': today,
                'check_in_time': now,
                'status': status_value,
                'late_minutes': late_minutes if status_value == 'late' else 0,
            })
            if serializer.is_valid():
                serializer.save(user=request.user)
            else:
                return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        
        return Response(serializer.data)
    
    @action(detail=False, methods=['post'])
    def check_out(self, request):
        today = timezone.now().date()
        shift_state = self._shift_state(today, create_if_auto=True)
        if shift_state['is_closed']:
            return Response({'error': 'Le travail global est déjà clôturé pour cette journée.'},
                            status=status.HTTP_423_LOCKED)
        record = AttendanceRecord.objects.filter(user=request.user, date=today).first()
        
        if not record:
            return Response({'error': 'Vous devez d\'abord pointer votre arrivée'}, 
                          status=status.HTTP_400_BAD_REQUEST)
        
        if record.check_out_time:
            return Response({'error': 'Départ déjà pointé'}, 
                          status=status.HTTP_400_BAD_REQUEST)
        if record.status == 'absent':
            return Response({'error': 'Impossible de pointer un départ sur une absence verrouillée.'},
                            status=status.HTTP_400_BAD_REQUEST)
        
        now = timezone.now()
        record.check_out_time = now
        if record.check_in_time:
            hours = (now - record.check_in_time).total_seconds() / 3600
            record.working_hours = round(hours, 2)
        record.save()
        recipients = User.objects.filter(is_active=True).filter(is_staff=True) | User.objects.filter(is_active=True, is_superuser=True)
        notify_users(
            recipients.distinct(),
            actor=request.user,
            event_type='check_out',
            title='Départ pointé',
            message=f"{request.user} a pointé son départ à {timezone.localtime(now).strftime('%H:%M:%S')}.",
            payload={'attendance_id': record.id, 'employee_id': request.user.id, 'date': today.isoformat()},
        )
        broadcast_event('attendance_updated', {'attendance_id': record.id, 'employee_id': request.user.id, 'date': today.isoformat()})
        
        serializer = self.get_serializer(record)
        return Response(serializer.data)

    def _parse_date(self, value):
        if not value:
            return None
        try:
            return date.fromisoformat(value)
        except ValueError:
            return None

    def _get_period_bounds(self, period):
        today = timezone.now().date()
        if period == 'weekly':
            start_date = today - timedelta(days=today.weekday())
            return start_date, start_date + timedelta(days=6)
        if period == 'yearly':
            return date(today.year, 1, 1), date(today.year, 12, 31)
        return date(today.year, today.month, 1), today

    def _count_work_days(self, start_date, end_date):
        days = (end_date - start_date).days + 1
        return sum(1 for day in range(days) if (start_date + timedelta(days=day)).weekday() < 5)

    def _percent(self, value, total):
        return round((value / total) * 100, 1) if total else 0

    def _late_minutes_for(self, local_datetime, selected_date=None):
        selected_date = selected_date or local_datetime.date()
        start_time = self._scheduled_start_datetime(selected_date)
        delay_seconds = (local_datetime - start_time).total_seconds()
        return max(int(delay_seconds // 60), 0)

    def _fallback_start_datetime(self, selected_date):
        return self._scheduled_start_datetime(selected_date)

    def _scheduled_start_datetime(self, selected_date):
        shift = DailyWorkShift.objects.filter(date=selected_date).first()
        scheduled_start_time = shift.scheduled_start_time if shift else time(hour=9, minute=0)
        return timezone.make_aware(
            datetime.combine(selected_date, scheduled_start_time),
            timezone.get_current_timezone()
        )

    def _shift_state(self, selected_date, include_record=False, create_if_auto=False):
        shift = DailyWorkShift.objects.filter(date=selected_date).first()
        local_now = timezone.localtime(timezone.now())
        fallback_start = self._fallback_start_datetime(selected_date)
        cycle_open_at = timezone.make_aware(
            datetime.combine(selected_date, time(hour=6, minute=0)),
            timezone.get_current_timezone()
        )
        is_today = selected_date == local_now.date()
        auto_active = is_today and local_now >= fallback_start
        can_configure_schedule = selected_date > local_now.date() or local_now >= cycle_open_at

        if create_if_auto and auto_active and not shift:
            shift = DailyWorkShift.objects.create(date=selected_date, started_at=fallback_start)

        is_closed = bool(shift and shift.is_closed)
        started_at = shift.started_at if shift and shift.started_at else (fallback_start if auto_active else None)
        is_active = bool(started_at and not is_closed and is_today)

        payload = {
            'date': selected_date.isoformat(),
            'is_today': is_today,
            'is_active': is_active,
            'is_closed': is_closed,
            'started_at': started_at,
            'closed_at': shift.closed_at if shift else None,
            'auto_start_at': fallback_start,
            'cycle_open_at': cycle_open_at,
            'can_configure_schedule': can_configure_schedule,
            'scheduled_start_time': shift.scheduled_start_time.strftime('%H:%M') if shift else '09:00',
            'schedule_overridden_at': shift.schedule_overridden_at if shift else None,
        }
        if include_record:
            payload['record'] = DailyWorkShiftSerializer(shift).data if shift else None
        return payload

class LeaveRequestViewSet(viewsets.ModelViewSet):
    queryset = LeaveRequest.objects.all()
    serializer_class = LeaveRequestSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if user.is_staff or user.is_superuser:
            return LeaveRequest.objects.all()
        return LeaveRequest.objects.filter(user=user)

    def perform_create(self, serializer):
        leave_request = serializer.save(user=self.request.user)
        recipients = User.objects.filter(is_active=True).filter(is_staff=True) | User.objects.filter(is_active=True, is_superuser=True)
        notify_users(
            recipients.distinct(),
            actor=self.request.user,
            event_type='leave_created',
            title='Nouvelle demande de congé',
            message=f"{self.request.user} demande un congé du {leave_request.start_date} au {leave_request.end_date}.",
            payload={'leave_request_id': leave_request.id},
        )

    @action(detail=True, methods=['post'])
    def approve(self, request, pk=None):
        leave_request = self.get_object()
        if not request.user.is_staff:
            return Response({'error': 'Permission denied'}, status=status.HTTP_403_FORBIDDEN)
        leave_request.status = 'approved'
        leave_request.approved_by = request.user
        leave_request.rejection_reason = ''
        leave_request.save()
        conversation_message = ConversationMessage.objects.create(
            leave_request=leave_request,
            sender=request.user,
            body=f"Demande approuvée pour la période du {leave_request.start_date} au {leave_request.end_date}.",
        )
        broadcast_event('chat_message', {
            'message': ConversationMessageSerializer(conversation_message).data,
            'thread_type': 'leave',
            'thread_id': leave_request.id,
            'employee_id': leave_request.user_id,
        }, [leave_request.user_id, request.user.id])
        notify_users(
            [leave_request.user],
            actor=request.user,
            event_type='leave_approved',
            title='Congé approuvé',
            message=f"Votre demande du {leave_request.start_date} au {leave_request.end_date} est approuvée.",
            payload={'leave_request_id': leave_request.id},
        )
        return Response(LeaveRequestSerializer(leave_request).data)

    @action(detail=True, methods=['post'])
    def reject(self, request, pk=None):
        leave_request = self.get_object()
        if not request.user.is_staff:
            return Response({'error': 'Permission denied'}, status=status.HTTP_403_FORBIDDEN)
        rejection_reason = (request.data.get('rejection_reason') or '').strip()
        if not rejection_reason:
            return Response({'rejection_reason': 'Le motif de refus est obligatoire.'},
                            status=status.HTTP_400_BAD_REQUEST)
        leave_request.status = 'rejected'
        leave_request.approved_by = request.user
        leave_request.rejection_reason = rejection_reason
        leave_request.save()
        conversation_message = ConversationMessage.objects.create(
            leave_request=leave_request,
            sender=request.user,
            body=f"Demande refusée: {rejection_reason}",
        )
        broadcast_event('chat_message', {
            'message': ConversationMessageSerializer(conversation_message).data,
            'thread_type': 'leave',
            'thread_id': leave_request.id,
            'employee_id': leave_request.user_id,
        }, [leave_request.user_id, request.user.id])
        notify_users(
            [leave_request.user],
            actor=request.user,
            event_type='leave_rejected',
            title='Congé refusé',
            message=rejection_reason,
            payload={'leave_request_id': leave_request.id},
        )
        return Response(LeaveRequestSerializer(leave_request).data)

    @action(detail=True, methods=['get', 'post'], url_path='messages')
    def messages(self, request, pk=None):
        leave_request = self.get_object()
        if leave_request.user != request.user and not (request.user.is_staff or request.user.is_superuser):
            return Response({'error': 'Permission denied'}, status=status.HTTP_403_FORBIDDEN)

        if request.method == 'GET':
            messages = leave_request.conversation_messages.select_related('sender')
            return Response(ConversationMessageSerializer(messages, many=True).data)

        body = (request.data.get('body') or '').strip()
        if not body:
            return Response({'body': 'Le message est obligatoire.'}, status=status.HTTP_400_BAD_REQUEST)

        message = ConversationMessage.objects.create(leave_request=leave_request, sender=request.user, body=body)
        admins = User.objects.filter(is_active=True).filter(is_staff=True) | User.objects.filter(is_active=True, is_superuser=True)
        participants = list(admins.distinct()) + [leave_request.user]
        payload = {
            'message': ConversationMessageSerializer(message).data,
            'thread_type': 'leave',
            'thread_id': leave_request.id,
            'employee_id': leave_request.user_id,
        }
        notify_users(
            participants,
            actor=request.user,
            event_type='chat_message',
            title='Nouveau message',
            message=f"{request.user} a envoyé un message sur une demande de congé.",
            payload=payload,
        )
        return Response(payload['message'], status=status.HTTP_201_CREATED)
