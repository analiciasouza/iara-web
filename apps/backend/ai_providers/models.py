from django.db import models
from django.db.models import Q

from core.models import BaseModel


class ProviderType(models.TextChoices):
    OPENAI = "openai", "OpenAI"
    QWEN = "qwen", "Qwen"
    GEMINI = "gemini", "Gemini"
    ANTHROPIC = "anthropic", "Claude"
    GROQ = "groq", "Groq"
    OPENROUTER = "openrouter", "OpenRouter"
    OLLAMA = "ollama", "Ollama (local)"
    CUSTOM = "custom", "Outro compatível"


class AIProvider(BaseModel):
    """Provedor de LLM cadastrado pelo administrador. No máximo um ativo por vez."""

    name = models.CharField(max_length=100)
    provider_type = models.CharField(max_length=20, choices=ProviderType.choices)
    base_url = models.URLField(max_length=500)
    model = models.CharField(max_length=200)
    # Fernet com `AI_ENCRYPTION_KEY` — a chave em texto puro nunca é gravada
    encrypted_api_key = models.TextField()
    json_mode = models.BooleanField(default=True)
    timeout_seconds = models.PositiveIntegerField(default=60)
    price_input_per_million = models.DecimalField(
        max_digits=10, decimal_places=4, null=True, blank=True
    )
    price_output_per_million = models.DecimalField(
        max_digits=10, decimal_places=4, null=True, blank=True
    )
    is_active = models.BooleanField(default=False)

    class Meta:
        # Ativo primeiro: o painel lê o provedor em uso da página 1
        ordering = ["-is_active", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["is_active"],
                condition=Q(is_active=True),
                name="ai_providers_single_active",
            )
        ]

    def __str__(self) -> str:
        return f"{self.name} ({self.model})"
