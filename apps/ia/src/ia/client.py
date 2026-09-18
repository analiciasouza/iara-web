"""Cliente OpenAI-compatível — única fronteira de rede do pacote.

Lê a própria configuração do ambiente (`LLM_BASE_URL`, `LLM_MODEL`, `LLM_API_KEY`),
nunca de `django.conf.settings`: é o que mantém `apps/ia` importável e testável
fora do Django (`architecture-web.md` §8.3).
"""

import os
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

from .exceptions import LLMPermanentError, LLMTemporaryError


def _build_client() -> OpenAI:
    return OpenAI(
        base_url=os.environ["LLM_BASE_URL"],
        api_key=os.environ["LLM_API_KEY"],
    )


def complete_chat(messages: list[dict[str, str]]) -> dict[str, Any]:
    """Envia `messages` para `/v1/chat/completions` e devolve a resposta crua.

    Rate limit, indisponibilidade e timeout viram `LLMTemporaryError` — o Celery deve
    repetir. Chave inválida ou outro erro de status inesperado vira `LLMPermanentError`.
    """
    client = _build_client()
    model = os.environ["LLM_MODEL"]
    try:
        response = client.chat.completions.create(
            model=model,
            messages=messages,
            response_format={"type": "json_object"},
        )
    except (RateLimitError, InternalServerError, APITimeoutError, APIConnectionError) as exc:
        raise LLMTemporaryError(str(exc)) from exc
    except AuthenticationError as exc:
        raise LLMPermanentError(str(exc)) from exc
    except APIStatusError as exc:
        raise LLMPermanentError(str(exc)) from exc
    return response.model_dump()
