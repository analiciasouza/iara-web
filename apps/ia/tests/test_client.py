"""Testes de `client.py` — a única fronteira de rede real do pacote.

Aqui mockamos o SDK da OpenAI em si (`openai.OpenAI`), não `ia.client` — este é o
módulo que *é* a fronteira, então o mock desce um nível, para o SDK do fornecedor.
"""

import logging
from types import SimpleNamespace

import httpx
import openai
import pytest

from ia import client
from ia.exceptions import LLMPermanentError, LLMTemporaryError
from ia.schemas import ConnectionCheck

MESSAGES = [{"role": "user", "content": "oi"}]


class _FakeOpenAI:
    """Registra os argumentos de construção e de cada chamada para os testes conferirem."""

    def __init__(self, *, result=None, exc=None, models=()):
        self.init_kwargs = {}
        self.create_kwargs = {}
        self._result = result
        self._exc = exc
        self._models = models
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self._create))
        self.models = SimpleNamespace(list=self._list)

    def _create(self, **kwargs):
        self.create_kwargs = kwargs
        if self._exc is not None:
            raise self._exc
        return self._result

    def _list(self):
        if self._exc is not None:
            raise self._exc
        return [SimpleNamespace(id=model_id) for model_id in self._models]


def _install_fake_client(monkeypatch, **kwargs) -> _FakeOpenAI:
    fake = _FakeOpenAI(**kwargs)

    def build(**init_kwargs):
        fake.init_kwargs = init_kwargs
        return fake

    monkeypatch.setattr(client, "OpenAI", build)
    return fake


class _FakeResponse:
    model = "qwen-plus-2025-01-25"
    usage = SimpleNamespace(prompt_tokens=10, completion_tokens=2)

    def model_dump(self):
        return {
            "model": "gpt-4o-mini",
            "choices": [{"message": {"role": "assistant", "content": "{}"}}],
            "usage": {"prompt_tokens": 10, "completion_tokens": 20},
        }


def _make_status_error(cls, status_code, message="erro simulado"):
    """`openai` exige uma `httpx.Response` real para montar o erro de status."""
    request = httpx.Request("POST", "https://example.invalid/v1/chat/completions")
    response = httpx.Response(status_code=status_code, request=request, json={"error": {}})
    return cls(message, response=response, body=None)


class TestCompleteChat:
    def test_returns_raw_dict_on_success(self, monkeypatch, llm_settings):
        _install_fake_client(monkeypatch, result=_FakeResponse())

        raw = client.complete_chat(MESSAGES, llm_settings)

        assert raw["model"] == "gpt-4o-mini"
        assert raw["usage"]["prompt_tokens"] == 10

    def test_logs_the_model_and_duration_without_the_messages(
        self, monkeypatch, llm_settings, caplog
    ):
        _install_fake_client(monkeypatch, result=_FakeResponse())
        caplog.set_level(logging.INFO, logger="ia.client")

        client.complete_chat(MESSAGES, llm_settings)

        assert "LLM respondeu em" in caplog.text
        assert llm_settings.model in caplog.text
        assert MESSAGES[0]["content"] not in caplog.text

    def test_uses_url_key_model_and_timeout_from_settings(self, monkeypatch, llm_settings):
        fake = _install_fake_client(monkeypatch, result=_FakeResponse())
        settings = llm_settings.model_copy(update={"timeout_seconds": 12.5})

        client.complete_chat(MESSAGES, settings)

        assert fake.init_kwargs == {
            "base_url": "https://provider.invalid/v1",
            "api_key": llm_settings.api_key.get_secret_value(),
            "timeout": 12.5,
        }
        assert fake.create_kwargs["model"] == "qwen-plus"

    def test_sends_response_format_when_json_mode_is_on(self, monkeypatch, llm_settings):
        fake = _install_fake_client(monkeypatch, result=_FakeResponse())

        client.complete_chat(MESSAGES, llm_settings)

        assert fake.create_kwargs["response_format"] == {"type": "json_object"}

    def test_omits_response_format_when_json_mode_is_off(self, monkeypatch, llm_settings):
        fake = _install_fake_client(monkeypatch, result=_FakeResponse())
        settings = llm_settings.model_copy(update={"json_mode": False})

        client.complete_chat(MESSAGES, settings)

        assert "response_format" not in fake.create_kwargs

    @pytest.mark.parametrize(
        "exc",
        [
            _make_status_error(openai.RateLimitError, 429),
            _make_status_error(openai.InternalServerError, 503),
            openai.APITimeoutError(request=httpx.Request("POST", "https://example.invalid")),
        ],
        ids=["429", "503", "timeout"],
    )
    def test_maps_transport_errors_to_temporary_error(self, monkeypatch, llm_settings, exc):
        _install_fake_client(monkeypatch, exc=exc)

        with pytest.raises(LLMTemporaryError):
            client.complete_chat(MESSAGES, llm_settings)

    def test_maps_authentication_error_to_permanent_error(self, monkeypatch, llm_settings):
        _install_fake_client(monkeypatch, exc=_make_status_error(openai.AuthenticationError, 401))

        with pytest.raises(LLMPermanentError, match="recusou a chave"):
            client.complete_chat(MESSAGES, llm_settings)

    def test_maps_unexpected_status_error_to_permanent_error(self, monkeypatch, llm_settings):
        _install_fake_client(monkeypatch, exc=_make_status_error(openai.BadRequestError, 400))

        with pytest.raises(LLMPermanentError):
            client.complete_chat(MESSAGES, llm_settings)


class TestKeyNeverInErrorMessage:
    @pytest.mark.parametrize(
        "exc_class, status_code, expected",
        [
            (openai.AuthenticationError, 401, LLMPermanentError),
            (openai.BadRequestError, 400, LLMPermanentError),
            (openai.RateLimitError, 429, LLMTemporaryError),
        ],
    )
    def test_key_echoed_by_provider_is_removed(
        self, monkeypatch, llm_settings, exc_class, status_code, expected
    ):
        key = llm_settings.api_key.get_secret_value()
        exc = _make_status_error(exc_class, status_code, f"Incorrect API key: {key}")
        _install_fake_client(monkeypatch, exc=exc)

        with pytest.raises(expected) as info:
            client.complete_chat(MESSAGES, llm_settings)

        assert key not in str(info.value)
        # sem encadear: a mensagem crua do provedor não vai parar no traceback do log
        assert info.value.__cause__ is None
        assert info.value.__suppress_context__ is True


class TestListModels:
    def test_returns_sorted_model_ids(self, monkeypatch, llm_settings):
        _install_fake_client(monkeypatch, models=["qwen-plus", "qwen-max", "qwen-turbo"])

        assert client.list_models(llm_settings) == ["qwen-max", "qwen-plus", "qwen-turbo"]

    def test_maps_errors_to_package_exceptions(self, monkeypatch, llm_settings):
        _install_fake_client(monkeypatch, exc=_make_status_error(openai.AuthenticationError, 401))

        with pytest.raises(LLMPermanentError):
            client.list_models(llm_settings)


class TestCheckConnection:
    def test_returns_model_latency_and_tokens(self, monkeypatch, llm_settings):
        fake = _install_fake_client(monkeypatch, result=_FakeResponse())

        result = client.check_connection(llm_settings)

        assert isinstance(result, ConnectionCheck)
        assert result.model == "qwen-plus-2025-01-25"
        assert result.latency_ms >= 0
        assert (result.input_tokens, result.output_tokens) == (10, 2)
        # o pedido mínimo não exige JSON: nem todo modelo aceita `response_format`
        assert "response_format" not in fake.create_kwargs

    def test_tolerates_response_without_model_and_usage(self, monkeypatch, llm_settings):
        response = SimpleNamespace(model=None, usage=None)
        _install_fake_client(monkeypatch, result=response)

        result = client.check_connection(llm_settings)

        assert result.model == "qwen-plus"
        assert (result.input_tokens, result.output_tokens) == (0, 0)

    def test_maps_errors_to_package_exceptions(self, monkeypatch, llm_settings):
        _install_fake_client(monkeypatch, exc=_make_status_error(openai.RateLimitError, 429))

        with pytest.raises(LLMTemporaryError):
            client.check_connection(llm_settings)
