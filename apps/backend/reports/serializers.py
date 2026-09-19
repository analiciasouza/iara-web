from rest_framework import serializers


class SummarySerializer(serializers.Serializer):
    """Só para documentação do schema (`drf-spectacular`) — não valida entrada."""

    active_teachers = serializers.IntegerField()
    lesson_plans_generated = serializers.IntegerField()
    success_rate = serializers.FloatField()
