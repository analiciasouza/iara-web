from datetime import timedelta

from django.db import models
from django.db.models import F, Q

from accounts.models import User
from core.models import BaseModel
from lesson_plans.models import LessonPlan


class Lesson(BaseModel):
    teacher = models.ForeignKey(User, on_delete=models.CASCADE, related_name="lessons")
    # apagar o plano não pode apagar a aula que já aconteceu (architecture-web.md §4.4)
    lesson_plan = models.ForeignKey(
        LessonPlan,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="lessons",
    )
    title = models.CharField(max_length=200)
    subject = models.CharField(max_length=100, blank=True)
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    location = models.CharField(max_length=200, blank=True)
    # turma ("3º Médio B"); `location` fica só com a sala
    class_group = models.CharField(max_length=100, blank=True)
    is_canceled = models.BooleanField(default=False)

    class Meta:
        indexes = [models.Index(fields=["teacher", "starts_at"])]
        constraints = [
            models.CheckConstraint(
                check=Q(ends_at__gt=F("starts_at")), name="lesson_ends_after_start"
            ),
        ]

    def __str__(self) -> str:
        return f"{self.title} ({self.teacher.email})"


class ReminderLead(models.IntegerChoices):
    """Antecedência do lembrete, em minutos. Lista fechada de propósito: o app mostra um
    seletor, e prazos longos cobrem compromissos como o exame periódico (NR-7)."""

    MINUTES_30 = 30, "30 minutos antes"
    HOUR_1 = 60, "1 hora antes"
    DAY_1 = 1_440, "1 dia antes"
    DAYS_3 = 4_320, "3 dias antes"
    DAYS_7 = 10_080, "7 dias antes"


class Activity(BaseModel):
    lesson = models.ForeignKey(
        Lesson, null=True, blank=True, on_delete=models.CASCADE, related_name="activities"
    )
    # denormalizado de propósito: a varredura de notificação (Fase 5) não pode
    # fazer JOIN por linha para descobrir o professor.
    teacher = models.ForeignKey(User, on_delete=models.CASCADE, related_name="activities")
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    starts_at = models.DateTimeField()
    is_done = models.BooleanField(default=False)
    # Desligado, a varredura de `notifications` não avisa esta atividade.
    reminder_enabled = models.BooleanField(default=True)
    reminder_lead_minutes = models.PositiveIntegerField(
        choices=ReminderLead.choices, default=ReminderLead.MINUTES_30
    )
    # Materializado (`starts_at - reminder_lead_minutes`) para a varredura filtrar por
    # índice em vez de calcular por linha — mesmo princípio do cronograma materializado.
    remind_at = models.DateTimeField(editable=False)
    # usados só pela varredura de notificação (Fase 5) — não expostos em serializer ainda.
    notified_at = models.DateTimeField(null=True, blank=True)
    # `null=True` explícito por spec (architecture-web.md §4.4): "nunca sincronizado" (None)
    # é um estado diferente de "sincronizado com ID vazio", que não deveria existir.
    external_event_id = models.CharField(max_length=255, null=True, blank=True)  # noqa: DJ001

    class Meta:
        indexes = [
            models.Index(fields=["remind_at", "notified_at"]),  # varredura de notificações
            models.Index(fields=["teacher", "starts_at"]),  # listagem do app
        ]

    def __str__(self) -> str:
        return f"{self.title} ({self.teacher.email})"

    def save(self, *args, **kwargs) -> None:
        # Recalculado em todo save, não só no service: assim nenhum caminho de escrita
        # (admin, factory, service) deixa `remind_at` defasado de `starts_at`.
        self.remind_at = self.starts_at - timedelta(minutes=self.reminder_lead_minutes)
        update_fields = kwargs.get("update_fields")
        if update_fields is not None and {"starts_at", "reminder_lead_minutes"} & set(
            update_fields
        ):
            kwargs["update_fields"] = {*update_fields, "remind_at"}
        super().save(*args, **kwargs)
