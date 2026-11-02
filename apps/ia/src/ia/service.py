"""Orquestra prompt -> client -> validação -> reparo (`architecture-web.md` §8.1).

Erro de transporte (`LLMTemporaryError`) sobe direto, sem tentativa de reparo — não é
problema de schema. Resposta com schema inválido ganha uma única tentativa de reparo;
se ainda assim falhar, `LLMPermanentError`.

Sem `settings` explícito, a configuração vem das variáveis `LLM_*` do ambiente.
"""

import json
import logging
from typing import Any

from pydantic import ValidationError

from . import client
from .config import LLMSettings, settings_from_env
from .exceptions import LLMPermanentError
from .pricing import estimate_cost
from .prompts import LessonPlanContext, build_messages, build_repair_messages, prompt_version
from .schemas import GeneratedPlan, PlanContent

logger = logging.getLogger(__name__)


def generate_lesson_plan(
    context: LessonPlanContext, settings: LLMSettings | None = None
) -> GeneratedPlan:
    """Ponto de entrada público do pacote: contexto de entrada -> plano validado."""
    if settings is None:
        settings = settings_from_env()
    raw = client.complete_chat(build_messages(context), settings)
    content, error = _parse_content(raw)
    if content is not None:
        return _build_generated_plan(content=content, raw=raw, settings=settings)

    # sem `error` na mensagem: o erro do Pydantic ecoa trechos da resposta do provedor
    logger.warning("Resposta do LLM fora do schema; tentando o reparo.")
    raw = client.complete_chat(build_repair_messages(_extract_text(raw), error), settings)
    content, error = _parse_content(raw)
    if content is None:
        raise LLMPermanentError(
            f"Resposta do provedor não segue o schema esperado após reparo: {error}"
        )
    return _build_generated_plan(content=content, raw=raw, settings=settings)


def _parse_content(raw: dict[str, Any]) -> tuple[PlanContent | None, str | None]:
    text = _extract_text(raw)
    if not text:
        return None, "resposta do provedor sem conteúdo de texto"
    try:
        data = json.loads(text)
        return PlanContent.model_validate(data), None
    except (json.JSONDecodeError, ValidationError) as exc:
        return None, str(exc)


def _extract_text(raw: dict[str, Any]) -> str:
    # `choices` vazio ou `content` nulo (recusa do provedor) não podem vazar como
    # KeyError/TypeError — o backend só conhece as exceções deste pacote
    try:
        content = raw["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError):
        return ""
    return content if isinstance(content, str) else ""


def _build_generated_plan(
    *, content: PlanContent, raw: dict[str, Any], settings: LLMSettings
) -> GeneratedPlan:
    usage = raw.get("usage") or {}
    input_tokens = usage.get("prompt_tokens", 0)
    output_tokens = usage.get("completion_tokens", 0)
    model = raw.get("model", "")
    cost = estimate_cost(
        model=model, input_tokens=input_tokens, output_tokens=output_tokens, settings=settings
    )
    return GeneratedPlan(
        content=content,
        raw=raw,
        model=model,
        input_tokens=input_tokens,
        output_tokens=output_tokens,
        cost=cost,
        prompt_version=prompt_version,
    )
