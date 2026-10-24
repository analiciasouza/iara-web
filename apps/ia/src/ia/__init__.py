"""Superfície pública do pacote — o backend importa só isto (`architecture-web.md` §8.2)."""

from .client import check_connection, list_models
from .config import LLMSettings
from .exceptions import LLMPermanentError, LLMTemporaryError
from .schemas import GeneratedPlan, PlanContent
from .service import generate_lesson_plan

__all__ = [
    "generate_lesson_plan",
    "list_models",
    "check_connection",
    "LLMSettings",
    "GeneratedPlan",
    "PlanContent",
    "LLMTemporaryError",
    "LLMPermanentError",
]
