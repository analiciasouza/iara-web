"""Templates versionados enviados ao provedor de LLM.

`prompt_version` é gravado pelo backend em cada `LessonPlan` gerado — sem isso não há
como correlacionar queda de qualidade com mudança de prompt (`architecture-web.md` §8.4).

O contexto de entrada não conhece o model Django `LessonPlan`: é um dict simples com os
mesmos campos de entrada do professor (`subject`, `grade`, `topic`, `duration_minutes`,
`notes` — ver `architecture-web.md` §4.3). Com `previous_content` e
`refinement_instructions`, o pedido vira ajuste do plano anterior (§8.4).
"""

import json
from typing import Any, NotRequired, TypedDict

prompt_version = "v2"


class LessonPlanContext(TypedDict):
    subject: str
    grade: str
    topic: str
    duration_minutes: int
    notes: str
    previous_content: NotRequired[dict[str, Any] | None]
    refinement_instructions: NotRequired[str]


_RESPONSE_SCHEMA_HINT = (
    '{"objectives": ["..."], '
    '"steps": [{"title": "...", "duration_minutes": 0, "description": "..."}], '
    '"resources": ["..."], "assessment": "..."}'
)

_SYSTEM_PROMPT = (
    "Você é um assistente que cria planos de aula para professores brasileiros de "
    "qualquer nível de ensino — da educação básica ao ensino técnico, à graduação e à "
    "pós-graduação. Adapte a linguagem, a profundidade do conteúdo e as estratégias "
    "didáticas ao nível informado pelo professor. "
    "Responda SOMENTE com um objeto JSON válido, sem texto fora do JSON, "
    f"seguindo exatamente este formato: {_RESPONSE_SCHEMA_HINT}"
)


def build_messages(context: LessonPlanContext) -> list[dict[str, str]]:
    """Monta as mensagens de `/v1/chat/completions` para a primeira tentativa.

    Com plano anterior e pedido de ajuste no contexto, delega ao refinamento.
    """
    previous_content = context.get("previous_content")
    instructions = context.get("refinement_instructions", "")
    if previous_content and instructions:
        return build_refinement_messages(context, previous_content, instructions)

    user_prompt = (
        f"{_teacher_input(context)}\n\n"
        "Gere um plano de aula completo em português seguindo o formato JSON pedido."
    )
    return [
        {"role": "system", "content": _SYSTEM_PROMPT},
        {"role": "user", "content": user_prompt},
    ]


def build_refinement_messages(
    context: LessonPlanContext, previous_content: dict[str, Any], instructions: str
) -> list[dict[str, str]]:
    """Pede o ajuste do plano anterior, preservando o que o professor não pediu para mudar."""
    user_prompt = (
        f"{_teacher_input(context)}\n\n"
        "Plano de aula atual:\n"
        f"{json.dumps(previous_content, ensure_ascii=False)}\n\n"
        "Ajuste pedido pelo professor:\n"
        f"{instructions}\n\n"
        "Ajuste o plano atual conforme o pedido, sem gerar um plano novo do zero. "
        "Mantenha igual tudo o que o pedido não mandar mudar e responda com o plano "
        "completo no formato JSON pedido."
    )
    return [
        {"role": "system", "content": _SYSTEM_PROMPT},
        {"role": "user", "content": user_prompt},
    ]


def _teacher_input(context: LessonPlanContext) -> str:
    return (
        f"Disciplina: {context['subject']}\n"
        f"Série/nível de ensino: {context['grade']}\n"
        f"Tema: {context['topic']}\n"
        f"Duração da aula: {context['duration_minutes']} minutos\n"
        f"Observações do professor: {context['notes'] or 'nenhuma'}"
    )


def build_repair_messages(invalid_output: str, error: str) -> list[dict[str, str]]:
    """Monta as mensagens da única tentativa de reparo, pedindo correção do JSON."""
    return [
        {"role": "system", "content": _SYSTEM_PROMPT},
        {
            "role": "user",
            "content": (
                "A resposta anterior não seguiu o formato JSON pedido.\n"
                f"Erro de validação: {error}\n\n"
                f"Resposta anterior:\n{invalid_output}\n\n"
                "Corrija e responda novamente SOMENTE com o JSON válido, sem texto adicional."
            ),
        },
    ]
