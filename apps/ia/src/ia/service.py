"""Orquestra prompt -> client -> validação -> reparo (`architecture-web.md` §8.1).

Erro de transporte (`LLMTemporaryError`) sobe direto, sem tentativa de reparo — não é
problema de schema. Resposta com schema inválido ganha uma única tentativa de reparo;
se ainda assim falhar, `LLMPermanentError`.

Sem `settings` explícito, a configuração vem das variáveis `LLM_*` do ambiente.
"""

import json
from typing import Any

from pydantic import ValidationError

from . import client
from .config import LLMSettings, settings_from_env
from .exceptions import LLMPermanentError
from .pricing import estimate_cost
from .prompts import (
    LessonPlanContext,
    build_messages,
    build_refinement_messages,
    build_repair_messages,
    prompt_version,
)
from .schemas import GeneratedPlan, PlanContent


def generate_lesson_plan(
    context: LessonPlanContext, settings: LLMSettings | None = None
) -> GeneratedPlan:
    """Ponto de entrada público do pacote: contexto de entrada -> plano validado.

    Com `previous_content` no contexto, ajusta esse plano em vez de criar um do zero.
    """
    if settings is None:
        settings = settings_from_env()
    expected_minutes = context["duration_minutes"]
    build_first_messages = (
        build_refinement_messages if "previous_content" in context else build_messages
    )
    raw = client.complete_chat(build_first_messages(context), settings)
    content, error = _parse_content(raw, expected_minutes)
    if content is not None:
        return _build_generated_plan(content=content, raw=raw, settings=settings)

    raw = client.complete_chat(build_repair_messages(_extract_text(raw), error), settings)
    content, error = _parse_content(raw, expected_minutes)
    if content is None:
        raise LLMPermanentError(
            f"Resposta do provedor não segue o schema esperado após reparo: {error}"
        )
    return _build_generated_plan(content=content, raw=raw, settings=settings)


def _parse_content(
    raw: dict[str, Any], expected_minutes: int
) -> tuple[PlanContent | None, str | None]:
    text = _extract_text(raw)
    if not text:
        return None, "resposta do provedor sem conteúdo de texto"
    try:
        content = PlanContent.model_validate(json.loads(text))
    except (json.JSONDecodeError, ValidationError) as exc:
        return None, str(exc)

    total_minutes = sum(step.duration_minutes for step in content.steps)
    if total_minutes != expected_minutes:
        return None, (
            f"a soma das durações das etapas é {total_minutes} minutos, "
            f"mas deve ser exatamente {expected_minutes}"
        )
    return content, None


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
