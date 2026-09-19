from rest_framework import serializers

from .models import LessonPlan


class LessonPlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = LessonPlan
        fields = [
            "id",
            "title",
            "subject",
            "grade",
            "topic",
            "duration_minutes",
            "notes",
            "status",
            "content",
            "error_message",
            "model_used",
            "prompt_version",
            "input_tokens",
            "output_tokens",
            "estimated_cost",
            "generated_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class LessonPlanCreateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200)
    subject = serializers.CharField(max_length=100)
    grade = serializers.CharField(max_length=50)
    topic = serializers.CharField()
    duration_minutes = serializers.IntegerField(min_value=1, default=50)
    notes = serializers.CharField(required=False, allow_blank=True, default="")
