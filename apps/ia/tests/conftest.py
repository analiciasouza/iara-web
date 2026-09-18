from collections.abc import Callable

import pytest

from ia import service as _ia_service
from ia.prompts import LessonPlanContext


@pytest.fixture
def sample_context() -> LessonPlanContext:
    return {
        "subject": "Matemática",
        "grade": "7º ano",
        "topic": "Frações",
        "duration_minutes": 50,
        "notes": "Turma com dificuldade em operações básicas.",
    }


def _make_raw_response(*, content: str, model: str = "gpt-4o-mini") -> dict:
    """Monta uma resposta crua no formato de `/v1/chat/completions`."""
    return {
        "id": "chatcmpl-test",
        "model": model,
        "choices": [{"message": {"role": "assistant", "content": content}}],
        "usage": {"prompt_tokens": 120, "completion_tokens": 340},
    }


@pytest.fixture
def raw_response_factory() -> Callable[..., dict]:
    return _make_raw_response


@pytest.fixture
def patch_complete_chat(monkeypatch) -> Callable[[Callable], None]:
    """Mocka `ia.client.complete_chat` — a única fronteira de rede do pacote (§16)."""

    def _patch(fn: Callable) -> None:
        monkeypatch.setattr(_ia_service.client, "complete_chat", fn)

    return _patch
