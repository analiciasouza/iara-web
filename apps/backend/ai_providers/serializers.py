from decimal import Decimal

from drf_spectacular.utils import extend_schema_field
from rest_framework import serializers

from . import services
from .models import AIProvider, ProviderType

# `0` faria o `ia.LLMSettings` recusar a configuração só na hora de gerar o plano
_MIN_TIMEOUT_SECONDS = 1
_MAX_TIMEOUT_SECONDS = 600

_PRICE_FIELD_OPTIONS = {
    "max_digits": 10,
    "decimal_places": 4,
    "min_value": Decimal("0"),
    "required": False,
    "allow_null": True,
}


class AIProviderSerializer(serializers.ModelSerializer):
    """Saída do provedor. A chave nunca sai: só os 4 últimos caracteres."""

    api_key_last4 = serializers.SerializerMethodField()

    class Meta:
        model = AIProvider
        fields = [
            "id",
            "name",
            "provider_type",
            "base_url",
            "model",
            "api_key_last4",
            "json_mode",
            "timeout_seconds",
            "price_input_per_million",
            "price_output_per_million",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    @extend_schema_field(serializers.CharField(allow_null=True, read_only=True))
    def get_api_key_last4(self, provider: AIProvider) -> str | None:
        return services.get_api_key_last4(provider)


class AIProviderCreateSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=100)
    provider_type = serializers.ChoiceField(choices=ProviderType.choices)
    base_url = serializers.URLField(max_length=500)
    model = serializers.CharField(max_length=200)
    api_key = serializers.CharField(write_only=True, style={"input_type": "password"})
    json_mode = serializers.BooleanField(required=False, default=True)
    timeout_seconds = serializers.IntegerField(
        required=False,
        default=60,
        min_value=_MIN_TIMEOUT_SECONDS,
        max_value=_MAX_TIMEOUT_SECONDS,
    )
    price_input_per_million = serializers.DecimalField(**_PRICE_FIELD_OPTIONS)
    price_output_per_million = serializers.DecimalField(**_PRICE_FIELD_OPTIONS)


class AIProviderUpdateSerializer(serializers.Serializer):
    """Todos os campos opcionais. `api_key` em branco ou ausente mantém a chave atual."""

    name = serializers.CharField(max_length=100, required=False)
    provider_type = serializers.ChoiceField(choices=ProviderType.choices, required=False)
    base_url = serializers.URLField(max_length=500, required=False)
    model = serializers.CharField(max_length=200, required=False)
    api_key = serializers.CharField(
        write_only=True, required=False, allow_blank=True, style={"input_type": "password"}
    )
    json_mode = serializers.BooleanField(required=False)
    timeout_seconds = serializers.IntegerField(
        required=False, min_value=_MIN_TIMEOUT_SECONDS, max_value=_MAX_TIMEOUT_SECONDS
    )
    price_input_per_million = serializers.DecimalField(**_PRICE_FIELD_OPTIONS)
    price_output_per_million = serializers.DecimalField(**_PRICE_FIELD_OPTIONS)


class ConnectionCheckSerializer(serializers.Serializer):
    model = serializers.CharField(read_only=True)
    latency_ms = serializers.IntegerField(read_only=True)
    input_tokens = serializers.IntegerField(read_only=True)
    output_tokens = serializers.IntegerField(read_only=True)


class ProviderModelsSerializer(serializers.Serializer):
    models = serializers.ListField(child=serializers.CharField(), read_only=True)
