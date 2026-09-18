"""Testes de `client.py` — a única fronteira de rede real do pacote.

Aqui mockamos o SDK da OpenAI em si (`openai.OpenAI`), não `ia.client` — este é o
módulo que *é* a fronteira, então o mock desce um nível, para o SDK do fornecedor.
"""

import openai
import pytest

from ia import client
from ia.exceptions import LLMPermanentError, LLMTemporaryError


@pytest.fixture(autouse=True)
def llm_env(monkeypatch):
    monkeypatch.setenv("LLM_BASE_URL", "https://example.invalid/v1")
    monkeypatch.setenv("LLM_MODEL", "gpt-4o-mini")
    monkeypatch.setenv("LLM_API_KEY", "sk-test")


class _FakeCompletions:
    def __init__(self, result=None, exc=None):
        self._result = result
        self._exc = exc

    def create(self, **kwargs):
        if self._exc is not None:
            raise self._exc
        return self._result


class _FakeChat:
    def __init__(self, completions):
        self.completions = completions


def _install_fake_client(monkeypatch, *, result=None, exc=None):
    completions = _FakeCompletions(result=result, exc=exc)
    fake_instance = type("FakeClient", (), {"chat": _FakeChat(completions)})()
    monkeypatch.setattr(client, "OpenAI", lambda **kwargs: fake_instance)


class _FakeResponse:
    def model_dump(self):
        return {
            "model": "gpt-4o-mini",
            "choices": [{"message": {"role": "assistant", "content": "{}"}}],
            "usage": {"prompt_tokens": 10, "completion_tokens": 20},
        }


def test_complete_chat_returns_raw_dict_on_success(monkeypatch):
    _install_fake_client(monkeypatch, result=_FakeResponse())

    raw = client.complete_chat([{"role": "user", "content": "oi"}])

    assert raw["model"] == "gpt-4o-mini"
    assert raw["usage"]["prompt_tokens"] == 10


def _make_status_error(cls, status_code):
    """`openai` exige uma `httpx.Response` real para montar o erro de status."""
    import httpx

    request = httpx.Request("POST", "https://example.invalid/v1/chat/completions")
    response = httpx.Response(status_code=status_code, request=request, json={"error": {}})
    return cls("erro simulado", response=response, body=None)


def test_complete_chat_maps_rate_limit_429_to_temporary_error(monkeypatch):
    exc = _make_status_error(openai.RateLimitError, 429)
    _install_fake_client(monkeypatch, exc=exc)

    with pytest.raises(LLMTemporaryError):
        client.complete_chat([{"role": "user", "content": "oi"}])


def test_complete_chat_maps_internal_server_error_503_to_temporary_error(monkeypatch):
    exc = _make_status_error(openai.InternalServerError, 503)
    _install_fake_client(monkeypatch, exc=exc)

    with pytest.raises(LLMTemporaryError):
        client.complete_chat([{"role": "user", "content": "oi"}])


def test_complete_chat_maps_timeout_to_temporary_error(monkeypatch):
    exc = openai.APITimeoutError(request=None)
    _install_fake_client(monkeypatch, exc=exc)

    with pytest.raises(LLMTemporaryError):
        client.complete_chat([{"role": "user", "content": "oi"}])


def test_complete_chat_maps_authentication_error_to_permanent_error(monkeypatch):
    exc = _make_status_error(openai.AuthenticationError, 401)
    _install_fake_client(monkeypatch, exc=exc)

    with pytest.raises(LLMPermanentError):
        client.complete_chat([{"role": "user", "content": "oi"}])


def test_complete_chat_maps_unexpected_status_error_to_permanent_error(monkeypatch):
    exc = _make_status_error(openai.BadRequestError, 400)
    _install_fake_client(monkeypatch, exc=exc)

    with pytest.raises(LLMPermanentError):
        client.complete_chat([{"role": "user", "content": "oi"}])
