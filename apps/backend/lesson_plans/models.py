from django.db import models

from accounts.models import User
from core.models import BaseModel


class PlanStatus(models.TextChoices):
    PENDING = "PENDING", "Pendente"
    PROCESSING = "PROCESSING", "Processando"
    COMPLETED = "COMPLETED", "Concluído"
    FAILED = "FAILED", "Erro"


class FeedbackAction(models.TextChoices):
    APPROVE = "APPROVE", "Aprovar"
    REJECT = "REJECT", "Gerar de novo"
    REFINE = "REFINE", "Detalhar"


class LessonPlan(BaseModel):
    teacher = models.ForeignKey(User, on_delete=models.CASCADE, related_name="lesson_plans")

    # entrada do professor
    title = models.CharField(max_length=200)
    subject = models.CharField(max_length=100)
    grade = models.CharField(max_length=50)
    topic = models.TextField()
    duration_minutes = models.PositiveIntegerField(default=50)
    notes = models.TextField(blank=True)

    # saída
    status = models.CharField(max_length=20, choices=PlanStatus.choices, default=PlanStatus.PENDING)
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

    # A saída e os metadados acima espelham a versão mais recente, para o contrato
    # publicado de `content`/`status` continuar valendo; o histórico está em `generations`.
    approved_generation = models.ForeignKey(
        "LessonPlanGeneration",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
    )

    class Meta:
        indexes = [models.Index(fields=["teacher", "-created_at"])]
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"{self.title} ({self.teacher.email})"

    @property
    def current_generation(self) -> "LessonPlanGeneration | None":
        # `.all()` aproveita o prefetch da listagem; sem prefetch, faz uma consulta.
        return max(self.generations.all(), key=lambda g: g.version, default=None)


class LessonPlanGeneration(BaseModel):
    """Uma versão gerada do plano: a primeira, um "gerar de novo" ou um refinamento."""

    lesson_plan = models.ForeignKey(
        LessonPlan, on_delete=models.CASCADE, related_name="generations"
    )
    version = models.PositiveIntegerField()
    source_generation = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="derived_generations",
    )
    refinement_instructions = models.TextField(max_length=1000, blank=True)
    prompt_sent = models.JSONField(null=True, blank=True)

    status = models.CharField(max_length=20, choices=PlanStatus.choices, default=PlanStatus.PENDING)
    content = models.JSONField(null=True, blank=True)
    error_message = models.TextField(blank=True)
    raw_response = models.JSONField(null=True, blank=True)
    model_used = models.CharField(max_length=100, blank=True)
    prompt_version = models.CharField(max_length=50, blank=True)
    input_tokens = models.PositiveIntegerField(null=True, blank=True)
    output_tokens = models.PositiveIntegerField(null=True, blank=True)
    estimated_cost = models.DecimalField(max_digits=10, decimal_places=6, null=True, blank=True)
    generated_at = models.DateTimeField(null=True, blank=True)

    feedback = models.CharField(max_length=20, choices=FeedbackAction.choices, blank=True)
    feedback_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["lesson_plan", "version"], name="unique_lesson_plan_version"
            )
        ]
        ordering = ["lesson_plan", "-version"]

    def __str__(self) -> str:
        return f"{self.lesson_plan.title} v{self.version}"
