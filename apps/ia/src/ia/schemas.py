"""Modelos Pydantic que dão forma à saída do LLM e ao resultado final do pacote.

Nenhum destes tipos conhece Django — o backend converte `GeneratedPlan` para os
campos do model `LessonPlan` (ver `architecture-web.md` §4.3), não o contrário.
"""

from decimal import Decimal

from pydantic import BaseModel


class PlanStep(BaseModel):
    title: str
    duration_minutes: int
    description: str


class PlanContent(BaseModel):
    objectives: list[str]
    steps: list[PlanStep]
    resources: list[str]
    assessment: str


class GeneratedPlan(BaseModel):
    content: PlanContent
    raw: dict
    model: str
    input_tokens: int
    output_tokens: int
    cost: Decimal
    prompt_version: str


class ConnectionCheck(BaseModel):
    """Resultado de `check_connection`: o modelo que respondeu, a latência e o consumo."""

    model: str
    latency_ms: int
    input_tokens: int
    output_tokens: int
