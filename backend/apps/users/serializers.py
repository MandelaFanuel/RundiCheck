from rest_framework import serializers
from apps.users.models import ConversationMessage, EmployeeWarning, Notification, PushSubscription, User

class UserSerializer(serializers.ModelSerializer):
    full_name = serializers.SerializerMethodField()
    profile_photo_url = serializers.SerializerMethodField()
    password = serializers.CharField(write_only=True, required=False, min_length=8)
    
    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'first_name', 'last_name', 'full_name', 
                  'position', 'department', 'phone_number', 'employee_type', 'profile_photo',
                  'profile_photo_url', 'is_active', 'is_staff', 'password']
        read_only_fields = ['id', 'full_name', 'profile_photo_url']
    
    def get_full_name(self, obj):
        return f"{obj.first_name} {obj.last_name}".strip()

    def get_profile_photo_url(self, obj):
        if not obj.profile_photo:
            return None
        request = self.context.get('request')
        if request:
            return request.build_absolute_uri(obj.profile_photo.url)
        return obj.profile_photo.url

    def create(self, validated_data):
        password = validated_data.pop('password', None)
        user = User(**validated_data)
        if password:
            user.set_password(password)
        else:
            user.set_unusable_password()
        user.save()
        return user

    def update(self, instance, validated_data):
        password = validated_data.pop('password', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if password:
            instance.set_password(password)
        instance.save()
        return instance

class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, required=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True, required=True, min_length=8)
    
    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'first_name', 'last_name', 'password', 'confirm_password', 'position', 'department', 'employee_type']
    
    def validate(self, data):
        # Vérifier que les mots de passe correspondent
        if data.get('password') != data.get('confirm_password'):
            raise serializers.ValidationError({"confirm_password": "Les mots de passe ne correspondent pas."})
        
        # Vérifier que l'email est unique
        if User.objects.filter(email=data.get('email')).exists():
            raise serializers.ValidationError({"email": "Un utilisateur avec cet email existe déjà."})
        
        # Vérifier que le username est unique
        if User.objects.filter(username=data.get('username')).exists():
            raise serializers.ValidationError({"username": "Ce nom d'utilisateur est déjà pris."})
        
        return data
    
    def create(self, validated_data):
        # Supprimer confirm_password des données
        validated_data.pop('confirm_password')
        password = validated_data.pop('password')
        
        user = User(**validated_data)
        user.employee_type = 'internal'
        user.is_staff = False
        user.is_superuser = False
        user.set_password(password)
        user.save()
        return user

class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField()


class EmployeeWarningSerializer(serializers.ModelSerializer):
    employee_name = serializers.SerializerMethodField()
    author_name = serializers.SerializerMethodField()

    class Meta:
        model = EmployeeWarning
        fields = [
            'id', 'employee', 'employee_name', 'author', 'author_name', 'subject',
            'message', 'response', 'responded_at', 'emailed', 'created_at',
        ]
        read_only_fields = [
            'id', 'employee', 'author', 'employee_name', 'author_name',
            'responded_at', 'emailed', 'created_at',
        ]

    def get_employee_name(self, obj):
        return f"{obj.employee.first_name} {obj.employee.last_name}".strip() or obj.employee.username

    def get_author_name(self, obj):
        if not obj.author:
            return None
        return f"{obj.author.first_name} {obj.author.last_name}".strip() or obj.author.username


class ConversationMessageSerializer(serializers.ModelSerializer):
    sender_name = serializers.SerializerMethodField()
    sender_is_admin = serializers.SerializerMethodField()

    class Meta:
        model = ConversationMessage
        fields = [
            'id', 'warning', 'leave_request', 'sender', 'sender_name',
            'sender_is_admin', 'body', 'created_at',
        ]
        read_only_fields = fields

    def get_sender_name(self, obj):
        return f"{obj.sender.first_name} {obj.sender.last_name}".strip() or obj.sender.username

    def get_sender_is_admin(self, obj):
        return bool(obj.sender.is_staff or obj.sender.is_superuser)


class NotificationSerializer(serializers.ModelSerializer):
    actor_name = serializers.SerializerMethodField()

    class Meta:
        model = Notification
        fields = [
            'id', 'user', 'actor', 'actor_name', 'event_type', 'title', 'message',
            'payload', 'is_read', 'created_at',
        ]
        read_only_fields = fields

    def get_actor_name(self, obj):
        if obj.actor:
            full_name = obj.actor.get_full_name() if hasattr(obj.actor, 'get_full_name') else ''
            return full_name or obj.actor.username
        return "Système"


class PushSubscriptionSerializer(serializers.ModelSerializer):
    keys = serializers.DictField(write_only=True, required=False)
    p256dh = serializers.CharField(write_only=True, required=False, allow_blank=False)
    auth = serializers.CharField(write_only=True, required=False, allow_blank=False)

    class Meta:
        model = PushSubscription
        fields = ['endpoint', 'keys', 'p256dh', 'auth']

    def to_internal_value(self, data):
        payload = dict(data)
        keys = payload.get('keys') or {}
        if isinstance(keys, dict):
            payload['p256dh'] = payload.get('p256dh') or keys.get('p256dh')
            payload['auth'] = payload.get('auth') or keys.get('auth')
        return super().to_internal_value(payload)

    def validate(self, attrs):
        if not attrs.get('p256dh') or not attrs.get('auth'):
            raise serializers.ValidationError({'keys': 'Les clés p256dh et auth sont obligatoires.'})
        return attrs

    def create(self, validated_data):
        validated_data.pop('keys', None)
        request = self.context.get('request')
        subscription, _ = PushSubscription.objects.update_or_create(
            endpoint=validated_data['endpoint'],
            defaults={
                'user': request.user,
                'p256dh': validated_data['p256dh'],
                'auth': validated_data['auth'],
                'user_agent': request.META.get('HTTP_USER_AGENT', ''),
                'is_active': True,
            },
        )
        return subscription
