from decimal import Decimal

import ia
from django.db import transaction

from . import crypto
from .models import AIProvider

_EDITABLE_FIELDS = {
    "name",
    "provider_type",
    "base_url",
    "model",
    "json_mode",
    "timeout_seconds",
    "price_input_per_million",
    "price_output_per_million",
}


class ActiveProviderDeletionError(Exception):
    """`delete_provider` chamado no provedor ativo."""


def create_provider(
    *,
    name: str,
    provider_type: str,
    base_url: str,
    model: str,
    api_key: str,
    json_mode: bool = True,
    timeout_seconds: int = 60,
    price_input_per_million: Decimal | None = None,
    price_output_per_million: Decimal | None = None,
) -> AIProvider:
    """Cadastra o provedor inativo — ativar é sempre um passo explícito."""
    return AIProvider.objects.create(
        name=name,
        provider_type=provider_type,
        base_url=base_url,
        model=model,
        encrypted_api_key=crypto.encrypt(api_key),
        json_mode=json_mode,
        timeout_seconds=timeout_seconds,
        price_input_per_million=price_input_per_million,
        price_output_per_million=price_output_per_million,
    )


def update_provider(*, provider: AIProvider, api_key: str = "", **changes) -> AIProvider:
    """Altera os campos informados. `api_key` em branco mantém a chave atual."""
    unknown = set(changes) - _EDITABLE_FIELDS
    if unknown:
        raise ValueError(f"Campos não editáveis: {', '.join(sorted(unknown))}.")
    for field, value in changes.items():
        setattr(provider, field, value)
    if api_key:
        provider.encrypted_api_key = crypto.encrypt(api_key)
    provider.save()
    return provider


def delete_provider(*, provider: AIProvider) -> None:
    if provider.is_active:
        raise ActiveProviderDeletionError(
            "Não é possível apagar o modelo de IA ativo. Ative outro antes."
        )
    provider.delete()


@transaction.atomic
def activate_provider(*, provider: AIProvider) -> AIProvider:
    """Torna `provider` o único ativo, desativando o anterior na mesma transação."""
    # o anterior sai antes de o novo entrar, senão a constraint de um ativo dispara.
    # Duas ativações simultâneas: a constraint barra a segunda com IntegrityError.
    previous = AIProvider.objects.filter(is_active=True).exclude(pk=provider.pk)
    previous.update(is_active=False)
    provider.is_active = True
    provider.save(update_fields=["is_active", "updated_at"])
    return provider


def get_active_settings() -> ia.LLMSettings | None:
    """Configuração do provedor ativo, lida do banco a cada geração.

    `None` sem provedor ativo: quem chama cai no fallback `LLM_*` do ambiente.
    Único ponto em que a chave sai do banco em texto puro.
    """
    provider = AIProvider.objects.filter(is_active=True).first()
    if provider is None:
        return None
    return ia.LLMSettings(
        base_url=provider.base_url,
        api_key=crypto.decrypt(provider.encrypted_api_key),
        model=provider.model,
        json_mode=provider.json_mode,
        timeout_seconds=provider.timeout_seconds,
        price_input_per_million=provider.price_input_per_million,
        price_output_per_million=provider.price_output_per_million,
    )
