from rest_framework import serializers
from rest_framework.fields import empty

from .models import Activity, Lesson, ReminderLead


class OmittableBooleanField(serializers.BooleanField):
    """Em form/multipart o DRF lê o booleano ausente como `False`; aqui ausente é ausente,
    e o padrão do model vale."""

    default_empty_html = empty


class LessonSerializer(serializers.ModelSerializer):
    class Meta:
        model = Lesson
        fields = [
            "id",
            "lesson_plan",
            "title",
            "subject",
            "starts_at",
            "ends_at",
            "location",
            "class_group",
            "is_canceled",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class LessonListQuerySerializer(serializers.Serializer):
    """Valida `?starts_after=&starts_before=` — ambos obrigatórios (§6.2)."""

    starts_after = serializers.DateTimeField()
    starts_before = serializers.DateTimeField()


class LessonCreateSerializer(serializers.Serializer):
    lesson_plan_id = serializers.UUIDField(required=False, allow_null=True)
    # Opcional: sem título, a aula leva o nome da disciplina (`services.create_lesson`).
    # Nenhum campo de entrada tem `default`: o `openapi-typescript` trata campo com `default`
    # como obrigatório. O vazio vem do service e do model.
    title = serializers.CharField(max_length=200, required=False, allow_blank=True)
    subject = serializers.CharField(max_length=100, required=False, allow_blank=True)
    starts_at = serializers.DateTimeField()
    ends_at = serializers.DateTimeField()
    location = serializers.CharField(max_length=200, required=False, allow_blank=True)
    class_group = serializers.CharField(max_length=100, required=False, allow_blank=True)

    def validate(self, attrs):
        # Não confiar só na `CheckConstraint` do banco: um `IntegrityError` estouraria
        # como 500 antes de chegar no `exception_handler` (contrato exige 400/VALIDATION).
        if attrs["ends_at"] <= attrs["starts_at"]:
            raise serializers.ValidationError(
                {"ends_at": ["Deve ser depois de starts_at."]}
            )
        return attrs


class LessonUpdateSerializer(serializers.Serializer):
    lesson_plan_id = serializers.UUIDField(required=False, allow_null=True)
    title = serializers.CharField(max_length=200, required=False)
    subject = serializers.CharField(max_length=100, required=False, allow_blank=True)
    starts_at = serializers.DateTimeField(required=False)
    ends_at = serializers.DateTimeField(required=False)
    location = serializers.CharField(max_length=200, required=False, allow_blank=True)
    class_group = serializers.CharField(max_length=100, required=False, allow_blank=True)
    is_canceled = serializers.BooleanField(required=False)

    def validate(self, attrs):
        # Em update parcial, um campo pode faltar no payload — cai para o valor atual
        # da instância (passada pela view) para a mesma checagem de `ends_at > starts_at`.
        starts_at = attrs.get("starts_at", getattr(self.instance, "starts_at", None))
        ends_at = attrs.get("ends_at", getattr(self.instance, "ends_at", None))
        if starts_at and ends_at and ends_at <= starts_at:
            raise serializers.ValidationError(
                {"ends_at": ["Deve ser depois de starts_at."]}
            )
        return attrs


class ActivitySerializer(serializers.ModelSerializer):
    class Meta:
        model = Activity
        fields = [
            "id",
            "lesson",
            "title",
            "description",
            "starts_at",
            "is_done",
            "reminder_enabled",
            "reminder_lead_minutes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields


class ActivityCreateSerializer(serializers.Serializer):
    lesson_id = serializers.UUIDField(required=False, allow_null=True)
    title = serializers.CharField(max_length=200)
    # Sem `default`, como em `LessonCreateSerializer`: o vazio vem do model.
    description = serializers.CharField(required=False, allow_blank=True)
    starts_at = serializers.DateTimeField()
    reminder_enabled = OmittableBooleanField(required=False)
    reminder_lead_minutes = serializers.ChoiceField(
        choices=ReminderLead.choices, required=False
    )


class ActivityListQuerySerializer(serializers.Serializer):
    """`?has_lesson=true` (com aula) ou `false` (avulsas); ausente lista todas."""

    # `allow_null`: sem ele, o DRF lê o parâmetro ausente na query como `False`.
    has_lesson = serializers.BooleanField(required=False, allow_null=True)


class ActivityUpdateSerializer(serializers.Serializer):
    lesson_id = serializers.UUIDField(required=False, allow_null=True)
    title = serializers.CharField(max_length=200, required=False)
    description = serializers.CharField(required=False, allow_blank=True)
    starts_at = serializers.DateTimeField(required=False)
    is_done = serializers.BooleanField(required=False)
    reminder_enabled = serializers.BooleanField(required=False)
    reminder_lead_minutes = serializers.ChoiceField(
        choices=ReminderLead.choices, required=False
    )
