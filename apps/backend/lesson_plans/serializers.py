from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from .models import LessonPlan


class PlanStepSerializer(serializers.Serializer):
    """Só para o schema: espelha `ia.schemas.PlanStep`."""

    title = serializers.CharField()
    duration_minutes = serializers.IntegerField()
    description = serializers.CharField()


class PlanContentSerializer(serializers.Serializer):
    """Só para o schema: espelha `ia.schemas.PlanContent`, gravado em `LessonPlan.content`."""

    objectives = serializers.ListField(child=serializers.CharField())
    steps = PlanStepSerializer(many=True)
    resources = serializers.ListField(child=serializers.CharField())
    assessment = serializers.CharField()


class LessonPlanSerializer(serializers.ModelSerializer):
    content = serializers.SerializerMethodField()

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

    # O JSON sai como foi gravado; o tipo só documenta o formato, que é `null` até o
    # plano chegar em `COMPLETED`.
    @extend_schema_field(PlanContentSerializer(allow_null=True))
    def get_content(self, lesson_plan: LessonPlan) -> dict | None:
        return lesson_plan.content


class LessonPlanListQuerySerializer(serializers.Serializer):
    """`?search=` (parte do título) e `?subject=` (disciplina exata), ambos opcionais."""

    search = serializers.CharField(required=False, allow_blank=True, max_length=200)
    subject = serializers.CharField(required=False, allow_blank=True, max_length=100)


class LessonPlanCreateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200)
    subject = serializers.CharField(max_length=100)
    grade = serializers.CharField(max_length=50)
    topic = serializers.CharField()
    # Sem `default` aqui de propósito: o `openapi-typescript` trata campo com `default`
    # como obrigatório. O padrão (50 e "") fica em `services.request_generation`.
    duration_minutes = serializers.IntegerField(min_value=1, required=False)
    notes = serializers.CharField(required=False, allow_blank=True)
