from rest_framework import serializers

from accounts.models import Institution, User

from . import exports, services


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


class ReportFilterSerializer(serializers.Serializer):
    """`?start_date=&end_date=&institution=` — os três opcionais; datas inclusivas."""

    start_date = serializers.DateField(required=False)
    end_date = serializers.DateField(required=False)
    institution = serializers.PrimaryKeyRelatedField(
        queryset=Institution.objects.all(), required=False
    )

    def validate(self, attrs):
        start_date, end_date = attrs.get("start_date"), attrs.get("end_date")
        if start_date and end_date and end_date < start_date:
            raise serializers.ValidationError(
                {"end_date": ["A data final deve ser igual ou posterior à inicial."]}
            )
        return attrs


class ReportExportSerializer(ReportFilterSerializer):
    """Filtro do relatório + `?file_type=` (`csv` por padrão, para não mudar o contrato)."""

    file_type = serializers.ChoiceField(choices=exports.FILE_TYPES, default=exports.CSV)


class BreakdownRowSerializer(serializers.Serializer):
    name = serializers.CharField()
    total = serializers.IntegerField()
    completed = serializers.IntegerField()


class ApprovalRowSerializer(serializers.Serializer):
    prompt_version = serializers.CharField()
    model_used = serializers.CharField()
    total = serializers.IntegerField()
    positive = serializers.IntegerField()
    negative = serializers.IntegerField()
    approval_rate = serializers.FloatField()


class LessonPlanReportSerializer(serializers.Serializer):
    """Só para documentação do schema (`drf-spectacular`) — não valida entrada."""

    total = serializers.IntegerField()
    completed = serializers.IntegerField()
    failed = serializers.IntegerField()
    in_progress = serializers.IntegerField()
    success_rate = serializers.FloatField()
    average_generation_seconds = serializers.FloatField(allow_null=True)
    by_subject = BreakdownRowSerializer(many=True)
    by_grade = BreakdownRowSerializer(many=True)
    feedback_total = serializers.IntegerField()
    feedback_positive = serializers.IntegerField()
    feedback_negative = serializers.IntegerField()
    approval_rate = serializers.FloatField()
    approval_by_version = ApprovalRowSerializer(many=True)


class TeacherUsageSerializer(serializers.ModelSerializer):
    institutions = serializers.SerializerMethodField()
    lesson_plans = serializers.IntegerField(source="lesson_plans_count")
    completed_lesson_plans = serializers.IntegerField(source="completed_lesson_plans_count")
    last_lesson_plan_at = serializers.DateTimeField(allow_null=True)

    class Meta:
        model = User
        fields = [
            "id",
            "name",
            "email",
            "is_active",
            "institutions",
            "lesson_plans",
            "completed_lesson_plans",
            "last_lesson_plan_at",
        ]
        read_only_fields = fields

    def get_institutions(self, teacher) -> list[str]:
        return services.institution_names(teacher)
