from rest_framework import viewsets, status, permissions
from rest_framework.decorators import action
from rest_framework.response import Response
from django.contrib.auth import authenticate, login, logout
from django.utils import timezone
from rest_framework.authtoken.models import Token
from django.conf import settings
from django.core.mail import send_mail
from apps.users.models import ConversationMessage, EmployeeWarning, Notification, User
from apps.users.push import send_push_to_users
from apps.users.realtime import broadcast_event
from apps.users.serializers import (
    EmployeeWarningSerializer,
    ConversationMessageSerializer,
    LoginSerializer,
    NotificationSerializer,
    PushSubscriptionSerializer,
    RegisterSerializer,
    UserSerializer,
)


def notify_users(users, *, actor=None, event_type, title, message='', payload=None):
    users = list(users)
    notified_users = [
        user for user in users
        if user and (not actor or user.id != actor.id or event_type.startswith('leave_'))
    ]
    notifications = [
        Notification(
            user=user,
            actor=actor,
            event_type=event_type,
            title=title,
            message=message,
            payload=payload or {},
        )
        for user in notified_users
    ]
    if notifications:
        Notification.objects.bulk_create(notifications)
        send_push_to_users(notified_users, title=title, message=message, payload=payload or {})
    target_ids = [user.id for user in users if user]
    broadcast_event(event_type, {'title': title, 'message': message, 'payload': payload or {}}, target_ids)

class UserViewSet(viewsets.ModelViewSet):
    queryset = User.objects.all()
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]
    
    def get_permissions(self):
        if self.action == 'create':
            return [permissions.IsAuthenticated()]
        return super().get_permissions()

    def get_queryset(self):
        queryset = User.objects.filter(is_staff=False, is_superuser=False).order_by('first_name', 'last_name', 'username')
        employee_type = self.request.query_params.get('employee_type')
        active = self.request.query_params.get('active')
        if employee_type in {'internal', 'external'}:
            queryset = queryset.filter(employee_type=employee_type)
        if active == 'true':
            queryset = queryset.filter(is_active=True)
        if active == 'false':
            queryset = queryset.filter(is_active=False)
        return queryset

    def perform_create(self, serializer):
        user = serializer.save()
        broadcast_event('employee_updated', {'employee_id': user.id})

    def perform_update(self, serializer):
        user = serializer.save()
        broadcast_event('employee_updated', {'employee_id': user.id})
    
    @action(detail=False, methods=['get', 'put', 'patch'])
    def profile(self, request):
        if request.method in {'PUT', 'PATCH'}:
            serializer = self.get_serializer(
                request.user,
                data=request.data,
                partial=request.method == 'PATCH',
                context={'request': request},
            )
            if serializer.is_valid():
                serializer.save()
                return Response(serializer.data)
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        serializer = self.get_serializer(request.user, context={'request': request})
        return Response(serializer.data)

    @action(detail=True, methods=['post'])
    def ban(self, request, pk=None):
        user = self.get_object()
        if user == request.user:
            return Response({'error': 'Vous ne pouvez pas bannir votre propre compte.'},
                            status=status.HTTP_400_BAD_REQUEST)
        user.is_active = False
        user.save(update_fields=['is_active'])
        Token.objects.filter(user=user).delete()
        broadcast_event('employee_updated', {'employee_id': user.id})
        return Response(UserSerializer(user, context={'request': request}).data)

    @action(detail=True, methods=['post'])
    def unban(self, request, pk=None):
        user = self.get_object()
        user.is_active = True
        user.save(update_fields=['is_active'])
        broadcast_event('employee_updated', {'employee_id': user.id})
        return Response(UserSerializer(user, context={'request': request}).data)

    @action(detail=True, methods=['get', 'post'])
    def warnings(self, request, pk=None):
        employee = self.get_object()
        if request.method == 'GET':
            warnings = EmployeeWarning.objects.filter(employee=employee)
            return Response(EmployeeWarningSerializer(warnings, many=True).data)

        serializer = EmployeeWarningSerializer(data=request.data)
        if serializer.is_valid():
            warning = serializer.save(employee=employee, author=request.user)
            emailed = False
            if employee.email:
                sent = send_mail(
                    subject=warning.subject,
                    message=warning.message,
                    from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', None),
                    recipient_list=[employee.email],
                    fail_silently=True,
                )
                emailed = sent > 0
                warning.emailed = emailed
                warning.save(update_fields=['emailed'])
            notify_users(
                [employee],
                actor=request.user,
                event_type='warning_created',
                title='Nouvel avertissement',
                message=warning.subject,
                payload={'warning_id': warning.id},
            )
            data = EmployeeWarningSerializer(warning).data
            data['emailed'] = emailed
            return Response(data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'], url_path='warnings/(?P<warning_id>[^/.]+)/respond')
    def respond_warning(self, request, pk=None, warning_id=None):
        employee = self.get_object()
        if employee != request.user and not (request.user.is_staff or request.user.is_superuser):
            return Response({'error': 'Permission denied'}, status=status.HTTP_403_FORBIDDEN)
        warning = EmployeeWarning.objects.filter(pk=warning_id, employee=employee).first()
        if not warning:
            return Response({'error': 'Avertissement introuvable'}, status=status.HTTP_404_NOT_FOUND)
        response_text = (request.data.get('response') or '').strip()
        if not response_text:
            return Response({'response': 'La réponse est obligatoire.'}, status=status.HTTP_400_BAD_REQUEST)
        warning.response = response_text
        warning.responded_at = timezone.now()
        warning.save(update_fields=['response', 'responded_at'])
        recipients = User.objects.filter(is_active=True).filter(is_staff=True) | User.objects.filter(is_active=True, is_superuser=True)
        notify_users(
            recipients.distinct(),
            actor=request.user,
            event_type='warning_response',
            title='Réponse à un avertissement',
            message=f"{employee} a répondu à un avertissement.",
            payload={'warning_id': warning.id, 'employee_id': employee.id},
        )
        return Response(EmployeeWarningSerializer(warning).data)

    @action(detail=True, methods=['get', 'post'], url_path='warnings/(?P<warning_id>[^/.]+)/messages')
    def warning_messages(self, request, pk=None, warning_id=None):
        employee = self.get_object()
        if employee != request.user and not (request.user.is_staff or request.user.is_superuser):
            return Response({'error': 'Permission denied'}, status=status.HTTP_403_FORBIDDEN)

        warning = EmployeeWarning.objects.filter(pk=warning_id, employee=employee).first()
        if not warning:
            return Response({'error': 'Avertissement introuvable'}, status=status.HTTP_404_NOT_FOUND)

        if request.method == 'GET':
            messages = warning.conversation_messages.select_related('sender')
            return Response(ConversationMessageSerializer(messages, many=True).data)

        body = (request.data.get('body') or '').strip()
        if not body:
            return Response({'body': 'Le message est obligatoire.'}, status=status.HTTP_400_BAD_REQUEST)

        message = ConversationMessage.objects.create(warning=warning, sender=request.user, body=body)
        if request.user == employee and not warning.response:
            warning.response = body
            warning.responded_at = timezone.now()
            warning.save(update_fields=['response', 'responded_at'])

        admins = User.objects.filter(is_active=True).filter(is_staff=True) | User.objects.filter(is_active=True, is_superuser=True)
        participants = list(admins.distinct()) + [employee]
        payload = {
            'message': ConversationMessageSerializer(message).data,
            'thread_type': 'warning',
            'thread_id': warning.id,
            'employee_id': employee.id,
        }
        notify_users(
            participants,
            actor=request.user,
            event_type='chat_message',
            title='Nouveau message',
            message=f"{request.user} a envoyé un message sur un avertissement.",
            payload=payload,
        )
        return Response(payload['message'], status=status.HTTP_201_CREATED)
    
    @action(detail=False, methods=['post'], permission_classes=[permissions.AllowAny])
    def register(self, request):
        serializer = RegisterSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.save()
            token, _ = Token.objects.get_or_create(user=user)
            admins = User.objects.filter(is_active=True).filter(is_staff=True) | User.objects.filter(is_active=True, is_superuser=True)
            notify_users(
                admins.distinct(),
                actor=user,
                event_type='employee_registered',
                title='Nouvel employé inscrit',
                message=f"{user} vient de créer un compte employé.",
                payload={'employee_id': user.id},
            )
            return Response({
                'message': 'Inscription réussie',
                'token': token.key,
                'user': UserSerializer(user, context={'request': request}).data
            }, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

class AuthViewSet(viewsets.ViewSet):
    permission_classes = [permissions.AllowAny]
    
    @action(detail=False, methods=['post'])
    def login(self, request):
        serializer = LoginSerializer(data=request.data)
        if serializer.is_valid():
            identifier = serializer.validated_data['username']
            username = identifier
            if '@' in identifier:
                matched_user = User.objects.filter(email__iexact=identifier).first()
                username = matched_user.username if matched_user else identifier.split('@')[0]
            user = authenticate(
                username=username,
                password=serializer.validated_data['password']
            )
            if user:
                login(request, user)
                token, _ = Token.objects.get_or_create(user=user)
                return Response({
                    'token': token.key,
                    'user': UserSerializer(user).data,
                    'message': 'Connexion réussie'
                })
        return Response({'error': 'Email ou mot de passe incorrect'}, status=status.HTTP_401_UNAUTHORIZED)
    
    @action(detail=False, methods=['post'])
    def logout(self, request):
        if request.user.is_authenticated:
            Token.objects.filter(user=request.user).delete()
            logout(request)
        return Response({'message': 'Déconnexion réussie'})
    
    @action(detail=False, methods=['get'])
    def check(self, request):
        if request.user.is_authenticated:
            return Response({
                'isAuthenticated': True, 
                'user': UserSerializer(request.user).data
            })
        return Response({'isAuthenticated': False})


class NotificationViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        queryset = Notification.objects.filter(user=self.request.user)
        unread = self.request.query_params.get('unread')
        if unread == 'true':
            queryset = queryset.filter(is_read=False)
        return queryset.order_by('-created_at')[:40]

    @action(detail=False, methods=['post'], url_path='mark-read')
    def mark_read(self, request):
        ids = request.data.get('ids')
        queryset = Notification.objects.filter(user=request.user, is_read=False)
        if isinstance(ids, list):
            queryset = queryset.filter(id__in=ids)
        updated = queryset.update(is_read=True)
        return Response({'updated': updated})

    @action(detail=False, methods=['get'], url_path='push-public-key')
    def push_public_key(self, request):
        return Response({'public_key': settings.WEB_PUSH_VAPID_PUBLIC_KEY})

    @action(detail=False, methods=['post'], url_path='push-subscribe')
    def push_subscribe(self, request):
        serializer = PushSubscriptionSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({'subscribed': True}, status=status.HTTP_201_CREATED)
