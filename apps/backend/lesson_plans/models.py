from django.db import models

from accounts.models import User
from core.models import BaseModel


class PlanStatus(models.TextChoices):
    PENDING = "PENDING", "Pendente"
    PROCESSING = "PROCESSING", "Processando"
    COMPLETED = "COMPLETED", "Concluído"
    FAILED = "FAILED", "Erro"


class FeedbackRating(models.TextChoices):
    POSITIVE = "POSITIVE", "Bom"
    NEGATIVE = "NEGATIVE", "Ruim"


class LessonPlan(BaseModel):
    teacher = models.ForeignKey(User, on_delete=models.CASCADE, related_name="lesson_plans")

    # entrada do professor
    title = models.CharField(max_length=200)
    subject = models.CharField(max_length=100)
    grade = models.CharField(max_length=50)
    topic = models.TextField()
    duration_minutes = models.PositiveIntegerField(default=50)
    notes = models.TextField(blank=True)

    # refinar cria outro plano: a avaliação do original continua ligada ao que foi avaliado
    refined_from = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.SET_NULL, related_name="refinements"
    )
    refinement_instructions = models.TextField(max_length=1000, blank=True)

    # saída
    status = models.CharField(
        max_length=20, choices=PlanStatus.choices, default=PlanStatus.PENDING
    )
    content = models.JSONField(null=True, blank=True)
    error_message = models.TextField(blank=True)

    # metadados de geração
    raw_response = models.JSONField(null=True, blank=True)
    model_used = models.CharField(max_length=100, blank=True)
    prompt_version = models.CharField(max_length=50, blank=True)
    input_tokens = models.PositiveIntegerField(null=True, blank=True)
    output_tokens = models.PositiveIntegerField(null=True, blank=True)
    estimated_cost = models.DecimalField(max_digits=10, decimal_places=6, null=True, blank=True)
    generated_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [models.Index(fields=["teacher", "-created_at"])]
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.title} ({self.teacher.email})"


class LessonPlanFeedback(BaseModel):
    lesson_plan = models.OneToOneField(
        LessonPlan, on_delete=models.CASCADE, related_name="feedback"
    )
    rating = models.CharField(max_length=20, choices=FeedbackRating.choices)
    comment = models.TextField(max_length=1000, blank=True)

    def __str__(self) -> str:
        return f"{self.get_rating_display()} ({self.lesson_plan_id})"
