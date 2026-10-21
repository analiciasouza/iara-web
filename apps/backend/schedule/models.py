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
    # usados só pela varredura de notificação (Fase 5) — não expostos em serializer ainda.
    notified_at = models.DateTimeField(null=True, blank=True)
    # `null=True` explícito por spec (architecture-web.md §4.4): "nunca sincronizado" (None)
    # é um estado diferente de "sincronizado com ID vazio", que não deveria existir.
    external_event_id = models.CharField(max_length=255, null=True, blank=True)  # noqa: DJ001

    class Meta:
        indexes = [
            models.Index(fields=["starts_at", "notified_at"]),  # varredura de notificações
            models.Index(fields=["teacher", "starts_at"]),  # listagem do app
        ]

    def __str__(self) -> str:
        return f"{self.title} ({self.teacher.email})"
