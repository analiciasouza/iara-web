"""Testes de `config.py` — `LLMSettings` explícito e fallback para as variáveis `LLM_*`."""

from decimal import Decimal

import pytest
from pydantic import ValidationError

from ia.config import DEFAULT_TIMEOUT_SECONDS, LLMSettings, settings_from_env
from ia.exceptions import LLMPermanentError

KEY = "sk-chave-que-nunca-aparece"


def _settings(**overrides) -> LLMSettings:
    values = {"base_url": "https://provider.invalid/v1", "api_key": KEY, "model": "qwen-plus"}
    values.update(overrides)
    return LLMSettings(**values)


class TestLLMSettings:
    def test_defaults(self):
        settings = _settings()

        assert settings.json_mode is True
        assert settings.timeout_seconds == DEFAULT_TIMEOUT_SECONDS
        assert settings.price_input_per_million is None
        assert settings.price_output_per_million is None

    def test_is_immutable(self):
        settings = _settings()

        with pytest.raises(ValidationError):
            settings.model = "outro-modelo"

    def test_key_stays_out_of_repr_and_str(self):
        settings = _settings()

        assert KEY not in repr(settings)
        assert KEY not in str(settings)
        assert settings.api_key.get_secret_value() == KEY

    @pytest.mark.parametrize(
        "overrides, field",
        [
            ({"base_url": ""}, "base_url"),
            ({"api_key": ""}, "api_key"),
            ({"model": ""}, "model"),
            ({"timeout_seconds": 0}, "timeout_seconds"),
            ({"price_input_per_million": Decimal("-1")}, "price_input_per_million"),
        ],
    )
    def test_invalid_value_raises_permanent_error_naming_the_field(self, overrides, field):
        with pytest.raises(LLMPermanentError, match=field) as info:
            _settings(**overrides)

        assert KEY not in str(info.value)
        assert info.value.__cause__ is None
        assert info.value.__suppress_context__ is True

    def test_missing_fields_are_listed_in_the_message(self):
        with pytest.raises(LLMPermanentError) as info:
            LLMSettings(api_key=KEY)

        assert "base_url, model" in str(info.value)
        assert KEY not in str(info.value)


class TestSettingsFromEnv:
    def test_builds_settings_from_llm_variables(self, monkeypatch):
        monkeypatch.setenv("LLM_BASE_URL", "https://env.invalid/v1")
        monkeypatch.setenv("LLM_MODEL", "gpt-4o")
        monkeypatch.setenv("LLM_API_KEY", KEY)

        settings = settings_from_env()

        assert settings.base_url == "https://env.invalid/v1"
        assert settings.model == "gpt-4o"
        assert settings.api_key.get_secret_value() == KEY

    def test_missing_variables_raise_permanent_error_naming_them(self, monkeypatch):
        monkeypatch.delenv("LLM_BASE_URL")
        monkeypatch.setenv("LLM_MODEL", "   ")

        with pytest.raises(LLMPermanentError) as info:
            settings_from_env()

        message = str(info.value)
        assert "LLM_BASE_URL" in message
        assert "LLM_MODEL" in message
        assert "LLM_API_KEY" not in message
        assert "sk-test" not in message
