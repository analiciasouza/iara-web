"""Templates versionados enviados ao provedor de LLM.

`prompt_version` é gravado pelo backend em cada `LessonPlan` gerado — sem isso não há
como correlacionar queda de qualidade com mudança de prompt (`architecture-web.md` §8.4).

O contexto de entrada não conhece o model Django `LessonPlan`: é um dict simples com os
mesmos campos de entrada do professor (`subject`, `grade`, `topic`, `duration_minutes`,
`notes` — ver `architecture-web.md` §4.3).
"""

from typing import TypedDict

prompt_version = "v1"


class LessonPlanContext(TypedDict):
    subject: str
    grade: str
    topic: str
    duration_minutes: int
    notes: str


_RESPONSE_SCHEMA_HINT = (
    '{"objectives": ["..."], '
    '"steps": [{"title": "...", "duration_minutes": 0, "description": "..."}], '
    '"resources": ["..."], "assessment": "..."}'
)

_SYSTEM_PROMPT = (
    "Você é um assistente que cria planos de aula para professores da educação básica "
    "brasileira. Responda SOMENTE com um objeto JSON válido, sem texto fora do JSON, "
    f"seguindo exatamente este formato: {_RESPONSE_SCHEMA_HINT}"
)


def build_messages(context: LessonPlanContext) -> list[dict[str, str]]:
    """Monta as mensagens de `/v1/chat/completions` para a primeira tentativa."""
    user_prompt = (
        f"Disciplina: {context['subject']}\n"
        f"Série: {context['grade']}\n"
        f"Tema: {context['topic']}\n"
        f"Duração da aula: {context['duration_minutes']} minutos\n"
        f"Observações do professor: {context['notes'] or 'nenhuma'}\n\n"
        "Gere um plano de aula completo em português seguindo o formato JSON pedido."
    )
    return [
        {"role": "system", "content": _SYSTEM_PROMPT},
        {"role": "user", "content": user_prompt},
    ]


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
