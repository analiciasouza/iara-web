"""Cliente OpenAI-compatível — única fronteira de rede do pacote.

Recebe a configuração pronta em um `LLMSettings`, nunca a lê de `django.conf.settings`:
é o que mantém `apps/ia` importável e testável fora do Django (`architecture-web.md` §8.3).
"""

import logging
import time
from collections.abc import Iterator
from contextlib import contextmanager
from typing import Any

from openai import (
    APIConnectionError,
    APIStatusError,
    APITimeoutError,
    AuthenticationError,
    InternalServerError,
    OpenAI,
    RateLimitError,
)

from .config import LLMSettings
from .exceptions import LLMPermanentError, LLMTemporaryError
from .schemas import ConnectionCheck

logger = logging.getLogger(__name__)

_TEMPORARY_ERRORS = (RateLimitError, InternalServerError, APITimeoutError, APIConnectionError)

_CHECK_MESSAGES = [{"role": "user", "content": "Responda apenas: ok"}]


def _build_client(settings: LLMSettings) -> OpenAI:
    return OpenAI(
        base_url=settings.base_url,
        api_key=settings.api_key.get_secret_value(),
        timeout=settings.timeout_seconds,
    )


def complete_chat(messages: list[dict[str, str]], settings: LLMSettings) -> dict[str, Any]:
    """Envia `messages` para `/v1/chat/completions` e devolve a resposta crua.

    Rate limit, indisponibilidade e timeout viram `LLMTemporaryError` — o Celery deve
    repetir. Chave inválida ou outro erro de status inesperado vira `LLMPermanentError`.
    """
    # nem todo provedor compatível aceita `response_format` — com `json_mode` desligado,
    # o formato fica a cargo do prompt e da validação Pydantic
    extra = {"response_format": {"type": "json_object"}} if settings.json_mode else {}
    logger.info("Chamada ao LLM iniciada (modelo=%s).", settings.model)
    started = time.perf_counter()
    with _mapped_errors(settings):
        response = _build_client(settings).chat.completions.create(
            model=settings.model, messages=messages, **extra
        )
    logger.info(
        "LLM respondeu em %.1fs (modelo=%s).", time.perf_counter() - started, settings.model
    )
    return response.model_dump()


def list_models(settings: LLMSettings) -> list[str]:
    """IDs dos modelos que o provedor expõe em `GET /v1/models`, em ordem alfabética."""
    with _mapped_errors(settings):
        page = _build_client(settings).models.list()
    return sorted(model.id for model in page)


def check_connection(settings: LLMSettings) -> ConnectionCheck:
    """Faz um pedido mínimo ao provedor para validar URL, chave e modelo de uma vez."""
    started = time.perf_counter()
    with _mapped_errors(settings):
        response = _build_client(settings).chat.completions.create(
            model=settings.model, messages=_CHECK_MESSAGES
        )
    latency_ms = round((time.perf_counter() - started) * 1000)
    usage = response.usage
    return ConnectionCheck(
        model=response.model or settings.model,
        latency_ms=latency_ms,
        input_tokens=usage.prompt_tokens if usage else 0,
        output_tokens=usage.completion_tokens if usage else 0,
    )


@contextmanager
def _mapped_errors(settings: LLMSettings) -> Iterator[None]:
    # `from None` impede que a exceção do SDK, com a mensagem crua do provedor, apareça
    # encadeada no traceback que o Celery grava em log
    try:
        yield
    except _TEMPORARY_ERRORS as exc:
        raise LLMTemporaryError(_redact(str(exc), settings)) from None
    except AuthenticationError:
        # o provedor costuma ecoar parte da chave recusada — a mensagem é fixa
        raise LLMPermanentError("O provedor de IA recusou a chave de API.") from None
    except APIStatusError as exc:
        raise LLMPermanentError(_redact(str(exc), settings)) from None


def _redact(message: str, settings: LLMSettings) -> str:
    return message.replace(settings.api_key.get_secret_value(), "***")
