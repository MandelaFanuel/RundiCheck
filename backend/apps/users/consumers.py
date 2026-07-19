from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.utils import timezone
from rest_framework.authtoken.models import Token

from apps.attendance.models import LeaveRequest
from apps.users.models import ConversationMessage, EmployeeWarning, User
from apps.users.serializers import ConversationMessageSerializer
from apps.users.views import notify_users


class RundiCheckConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        self.user = await self._authenticate()
        if not self.user:
            await self.close(code=4401)
            return

        await self.channel_layer.group_add('rundicheck', self.channel_name)
        await self.accept()
        await self.send_json({'event_type': 'connected', 'payload': {'user_id': self.user.id}})

    async def disconnect(self, _code):
        await self.channel_layer.group_discard('rundicheck', self.channel_name)

    async def rundicheck_event(self, event):
        user_ids = event.get('user_ids') or []
        if user_ids and self.user.id not in user_ids:
            return
        await self.send_json({
            'event_type': event.get('event_type'),
            'payload': event.get('payload') or {},
        })

    async def receive_json(self, content, **_kwargs):
        if content.get('event_type') != 'chat_message':
            await self.send_json({
                'event_type': 'error',
                'payload': {'error': 'Event WebSocket non supporté.'},
            })
            return

        result = await self._create_chat_message(
            thread_type=content.get('thread_type'),
            thread_id=content.get('thread_id'),
            body=content.get('body'),
        )
        if result.get('error'):
            await self.send_json({'event_type': 'chat_error', 'payload': result})

    @database_sync_to_async
    def _authenticate(self):
        query = self.scope.get('query_string', b'').decode()
        token_key = ''
        for part in query.split('&'):
            key, _, value = part.partition('=')
            if key == 'token':
                token_key = value
                break
        if not token_key:
            return None
        token = Token.objects.select_related('user').filter(key=token_key, user__is_active=True).first()
        return token.user if token else None

    @database_sync_to_async
    def _create_chat_message(self, *, thread_type, thread_id, body):
        body = (body or '').strip()
        if not body:
            return {'error': 'Le message est obligatoire.'}

        is_admin = self.user.is_staff or self.user.is_superuser
        if thread_type == 'warning':
            warning = EmployeeWarning.objects.select_related('employee').filter(pk=thread_id).first()
            if not warning:
                return {'error': 'Avertissement introuvable.'}
            if warning.employee_id != self.user.id and not is_admin:
                return {'error': 'Permission denied'}

            message = ConversationMessage.objects.create(warning=warning, sender=self.user, body=body)
            if warning.employee_id == self.user.id and not warning.response:
                warning.response = body
                warning.responded_at = timezone.now()
                warning.save(update_fields=['response', 'responded_at'])

            admins = User.objects.filter(is_active=True).filter(is_staff=True) | User.objects.filter(is_active=True, is_superuser=True)
            participants = list(admins.distinct()) + [warning.employee]
            payload = {
                'message': ConversationMessageSerializer(message).data,
                'thread_type': 'warning',
                'thread_id': warning.id,
                'employee_id': warning.employee_id,
            }
            notify_users(
                participants,
                actor=self.user,
                event_type='chat_message',
                title='Nouveau message',
                message=f"{self.user} a envoyé un message sur un avertissement.",
                payload=payload,
            )
            return payload

        if thread_type == 'leave':
            leave_request = LeaveRequest.objects.select_related('user').filter(pk=thread_id).first()
            if not leave_request:
                return {'error': 'Demande de congé introuvable.'}
            if leave_request.user_id != self.user.id and not is_admin:
                return {'error': 'Permission denied'}

            message = ConversationMessage.objects.create(leave_request=leave_request, sender=self.user, body=body)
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
                actor=self.user,
                event_type='chat_message',
                title='Nouveau message',
                message=f"{self.user} a envoyé un message sur une demande de congé.",
                payload=payload,
            )
            return payload

        return {'error': 'Type de conversation invalide.'}
