from rest_framework import serializers

from .models import Notification, Platform, PushDevice


class PushDeviceSerializer(serializers.ModelSerializer):
    class Meta:
        model = PushDevice
        fields = ["id", "expo_token", "platform", "is_active", "created_at", "updated_at"]
        read_only_fields = fields


class PushDeviceCreateSerializer(serializers.Serializer):
    expo_token = serializers.CharField(max_length=255)
    platform = serializers.ChoiceField(choices=Platform.choices)


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ["id", "kind", "title", "message", "created_at"]
        read_only_fields = fields
