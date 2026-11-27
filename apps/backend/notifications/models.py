from django.db import models

from accounts.models import User
from core.models import BaseModel


class Platform(models.TextChoices):
    IOS = "IOS", "iOS"
    ANDROID = "ANDROID", "Android"


class PushDevice(BaseModel):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="push_devices")
    # unique globalmente, não por usuário: um aparelho pertence a uma conta por vez —
    # ver `register_device` em services.py (architecture-web.md §4.6).
    expo_token = models.CharField(max_length=255, unique=True)
    platform = models.CharField(max_length=20, choices=Platform.choices)
    is_active = models.BooleanField(default=True)

    class Meta:
        indexes = [models.Index(fields=["user", "is_active"])]

    def __str__(self) -> str:
        return f"{self.user.email} ({self.platform})"


class NotificationKind(models.TextChoices):
    ACTIVITY_REMINDER = "ACTIVITY_REMINDER", "Lembrete de atividade"
    LESSON_PLAN_COMPLETED = "LESSON_PLAN_COMPLETED", "Plano de aula pronto"
    LESSON_PLAN_FAILED = "LESSON_PLAN_FAILED", "Plano de aula não gerado"


class Notification(BaseModel):
    """Item do sino do app. Só leitura para o professor: sem lida/não lida."""

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="notifications")
    kind = models.CharField(max_length=30, choices=NotificationKind.choices)
    title = models.CharField(max_length=200)
    message = models.CharField(max_length=500)

    class Meta:
        indexes = [models.Index(fields=["user", "-created_at"])]

    def __str__(self) -> str:
        return f"{self.title} ({self.user.email})"
