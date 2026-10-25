from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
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


# o painel espera a resposta de "Testar conexão" e de "Listar modelos": o timeout de
# geração (padrão 60 s) deixaria o administrador olhando um carregando sem fim
CHECK_TIMEOUT_SECONDS = 10

# chave curta demais: mostrar 4 caracteres revelaria quase toda ela
_MIN_LENGTH_FOR_LAST4 = 8
_MASKED_LAST4 = "****"

_UNAVAILABLE_MESSAGE = (
    "O provedor de IA não respondeu a tempo ou está indisponível. Tente novamente em instantes."
)


class ActiveProviderDeletionError(Exception):
    """`delete_provider` chamado no provedor ativo."""


class ProviderRequestError(Exception):
    """O provedor recusou o pedido (chave, modelo ou URL errados) — repetir não resolve."""


class ProviderUnavailableError(Exception):
    """O provedor não respondeu (timeout, rede, rate limit, 5xx) — vale tentar de novo."""


@dataclass(frozen=True)
class ConnectionResult:
    model: str
    latency_ms: int
    input_tokens: int
    output_tokens: int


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


def build_settings(provider: AIProvider, *, timeout_seconds: float | None = None) -> ia.LLMSettings:
    """`ia.LLMSettings` de `provider`. Único ponto em que a chave sai do banco em texto puro.

    `timeout_seconds` substitui o do provedor (ex.: teste de conexão pelo painel).
    """
    return ia.LLMSettings(
        base_url=provider.base_url,
        api_key=crypto.decrypt(provider.encrypted_api_key),
        model=provider.model,
        json_mode=provider.json_mode,
        timeout_seconds=provider.timeout_seconds if timeout_seconds is None else timeout_seconds,
        price_input_per_million=provider.price_input_per_million,
        price_output_per_million=provider.price_output_per_million,
    )


def get_active_settings() -> ia.LLMSettings | None:
    """Configuração do provedor ativo, lida do banco a cada geração.

    `None` sem provedor ativo: quem chama cai no fallback `LLM_*` do ambiente.
    """
    provider = AIProvider.objects.filter(is_active=True).first()
    if provider is None:
        return None
    return build_settings(provider)


def get_api_key_last4(provider: AIProvider) -> str | None:
    """Final da chave para o painel reconhecê-la. `None` se a chave salva estiver ilegível.

    Ilegível não derruba a listagem: o administrador precisa ver o provedor para
    cadastrar a chave de novo.
    """
    try:
        api_key = crypto.decrypt(provider.encrypted_api_key)
    except crypto.EncryptionKeyError:
        return None
    if len(api_key) < _MIN_LENGTH_FOR_LAST4:
        return _MASKED_LAST4
    return api_key[-4:]


def check_provider_connection(*, provider: AIProvider) -> ConnectionResult:
    """Pedido mínimo ao provedor para validar URL, chave e modelo de uma vez."""
    with _translated_errors(provider):
        result = ia.check_connection(_check_settings(provider))
    return ConnectionResult(
        model=result.model,
        latency_ms=result.latency_ms,
        input_tokens=result.input_tokens,
        output_tokens=result.output_tokens,
    )


def list_provider_models(*, provider: AIProvider) -> list[str]:
    """Modelos que o provedor expõe, para o painel oferecer um select."""
    with _translated_errors(provider):
        return ia.list_models(_check_settings(provider))


def _check_settings(provider: AIProvider) -> ia.LLMSettings:
    return build_settings(provider, timeout_seconds=CHECK_TIMEOUT_SECONDS)


@contextmanager
def _translated_errors(provider: AIProvider) -> Iterator[None]:
    """Erros do `ia` viram erros deste domínio, com mensagem pt-BR e sem a chave."""
    try:
        yield
    except ia.LLMTemporaryError:
        raise ProviderUnavailableError(_UNAVAILABLE_MESSAGE) from None
    except ia.LLMPermanentError as exc:
        detail = _redacted(str(exc), provider)
        raise ProviderRequestError(f"Não foi possível usar o provedor de IA: {detail}") from None


def _redacted(message: str, provider: AIProvider) -> str:
    # o `ia` já mascara a chave; mascarar de novo aqui protege contra uma mensagem
    # nova do pacote que esqueça disso
    api_key = crypto.decrypt(provider.encrypted_api_key)
    return message.replace(api_key, "***") if api_key else message
