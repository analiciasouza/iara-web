from collections.abc import Callable

import pytest

from ia import service as _ia_service
from ia.config import LLMSettings
from ia.prompts import LessonPlanContext

SECRET_KEY = "sk-test-super-secreta-123"


@pytest.fixture(autouse=True)
def llm_env(monkeypatch):
    """Fallback do ambiente sempre válido; quem testa a ausência apaga a variável."""
    monkeypatch.setenv("LLM_BASE_URL", "https://example.invalid/v1")
    monkeypatch.setenv("LLM_MODEL", "gpt-4o-mini")
    monkeypatch.setenv("LLM_API_KEY", SECRET_KEY)


@pytest.fixture
def llm_settings() -> LLMSettings:
    return LLMSettings(
        base_url="https://provider.invalid/v1", api_key=SECRET_KEY, model="qwen-plus"
    )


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
