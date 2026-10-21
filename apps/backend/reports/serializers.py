from rest_framework import serializers


class SummarySerializer(serializers.Serializer):
    """Só para documentação do schema (`drf-spectacular`) — não valida entrada."""

    active_teachers = serializers.IntegerField()
    lesson_plans_generated = serializers.IntegerField()
    success_rate = serializers.FloatField()


class DailySummaryQuerySerializer(serializers.Serializer):
    """Valida `?starts_after=&starts_before=` — o início e o fim do dia no fuso do app."""

    starts_after = serializers.DateTimeField()
    starts_before = serializers.DateTimeField()

    def validate(self, attrs):
        if attrs["starts_before"] <= attrs["starts_after"]:
            raise serializers.ValidationError(
                {"starts_before": ["Deve ser depois de starts_after."]}
            )
        return attrs


class DailySummarySerializer(serializers.Serializer):
    """Só para documentação do schema (`drf-spectacular`) — não valida entrada."""

    lesson_plans = serializers.IntegerField()
    lessons = serializers.IntegerField()
    activities = serializers.IntegerField()
