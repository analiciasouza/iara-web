"""Superfície pública do pacote — o backend importa só isto (`architecture-web.md` §8.2)."""

from .exceptions import LLMPermanentError, LLMTemporaryError
from .schemas import GeneratedPlan, PlanContent
from .service import generate_lesson_plan

__all__ = [
    "generate_lesson_plan",
    "GeneratedPlan",
    "PlanContent",
    "LLMTemporaryError",
    "LLMPermanentError",
]
