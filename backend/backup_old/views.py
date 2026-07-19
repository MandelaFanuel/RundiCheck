from rest_framework import viewsets, status, permissions
from rest_framework.decorators import action
from rest_framework.response import Response
from django.utils import timezone
from datetime import timedelta
from apps.attendance.models import AttendanceRecord
from apps.attendance.serializers import AttendanceRecordSerializer

class AttendanceRecordViewSet(viewsets.ModelViewSet):
    serializer_class = AttendanceRecordSerializer
    permission_classes = [permissions.IsAuthenticated]
    
    def get_queryset(self):
        """Retourne les pointages selon l'utilisateur"""
        user = self.request.user
        if user.is_staff or user.is_superuser:
            return AttendanceRecord.objects.all().order_by('-date', '-check_in_time')
        return AttendanceRecord.objects.filter(user=user).order_by('-date', '-check_in_time')
    
    def perform_create(self, serializer):
        """Crée un pointage pour l'utilisateur connecté"""
        serializer.save(user=self.request.user)
    
    @action(detail=False, methods=['get'])
    def today(self, request):
        """Récupère les pointages du jour"""
        today = timezone.now().date()
        queryset = self.get_queryset().filter(date=today)
        serializer = self.get_serializer(queryset, many=True)
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'])
    def week(self, request):
        """Récupère les pointages de la semaine"""
        today = timezone.now().date()
        start_of_week = today - timedelta(days=today.weekday())
        queryset = self.get_queryset().filter(date__gte=start_of_week, date__lte=today)
        serializer = self.get_serializer(queryset, many=True)
        return Response(serializer.data)
    
    @action(detail=False, methods=['get'])
    def month(self, request):
        """Récupère les pointages du mois"""
        today = timezone.now().date()
        start_of_month = today.replace(day=1)
        queryset = self.get_queryset().filter(date__gte=start_of_month, date__lte=today)
        serializer = self.get_serializer(queryset, many=True)
        return Response(serializer.data)
    
    @action(detail=False, methods=['post'])
    def check_in(self, request):
        """Pointer l'arrivée"""
        today = timezone.now().date()
        existing = AttendanceRecord.objects.filter(user=request.user, date=today).first()
        
        if existing and existing.check_in_time:
            return Response(
                {'error': 'Vous avez déjà pointé votre arrivée aujourd\'hui'}, 
                status=status.HTTP_400_BAD_REQUEST
            )
        
        now = timezone.now()
        # Détermine le statut basé sur l'heure (9h = heure de début)
        status_value = 'late' if now.hour >= 9 else 'present'
        
        if existing:
            existing.check_in_time = now
            existing.status = status_value
            existing.save()
            serializer = self.get_serializer(existing)
        else:
            serializer = self.get_serializer(data={
                'date': today,
                'check_in_time': now,
                'status': status_value
            })
            if serializer.is_valid():
                serializer.save(user=request.user)
            else:
                return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        
        return Response({
            'data': serializer.data,
            'message': f'Arrivée pointée à {now.strftime("%H:%M")}'
        })
    
    @action(detail=False, methods=['post'])
    def check_out(self, request):
        """Pointer le départ"""
        today = timezone.now().date()
        record = AttendanceRecord.objects.filter(user=request.user, date=today).first()
        
        if not record:
            return Response(
                {'error': 'Vous devez d\'abord pointer votre arrivée'}, 
                status=status.HTTP_400_BAD_REQUEST
            )
        
        if record.check_out_time:
            return Response(
                {'error': 'Vous avez déjà pointé votre départ aujourd\'hui'}, 
                status=status.HTTP_400_BAD_REQUEST
            )
        
        now = timezone.now()
        record.check_out_time = now
        
        # Calcul des heures travaillées
        if record.check_in_time:
            hours = (now - record.check_in_time).total_seconds() / 3600
            record.working_hours = round(hours, 2)
        
        record.save()
        
        serializer = self.get_serializer(record)
        return Response({
            'data': serializer.data,
            'message': f'Départ pointé à {now.strftime("%H:%M")} - {record.working_hours} heures travaillées'
        })
    
    @action(detail=True, methods=['put'])
    def update_status(self, request, pk=None):
        """Met à jour le statut d'un pointage (admin seulement)"""
        if not request.user.is_staff:
            return Response(
                {'error': 'Permission non accordée'}, 
                status=status.HTTP_403_FORBIDDEN
            )
        
        record = self.get_object()
        status_value = request.data.get('status')
        
        if status_value in ['present', 'absent', 'late', 'on_leave']:
            record.status = status_value
            record.save()
            serializer = self.get_serializer(record)
            return Response(serializer.data)
        
        return Response(
            {'error': 'Statut invalide'}, 
            status=status.HTTP_400_BAD_REQUEST
        )