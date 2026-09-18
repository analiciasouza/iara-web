from rest_framework import serializers


class HealthCheckSerializer(serializers.Serializer):
    """Só para documentação do schema (`drf-spectacular`) — não valida entrada."""

    status = serializers.CharField()
    checks = serializers.DictField(child=serializers.BooleanField())
