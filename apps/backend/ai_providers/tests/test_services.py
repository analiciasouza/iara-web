from decimal import Decimal
from types import SimpleNamespace

import ia
import pytest
from cryptography.fernet import Fernet

from ai_providers import crypto, services
from ai_providers.models import AIProvider, ProviderType

from .factories import PLAIN_API_KEY, AIProviderFactory

pytestmark = pytest.mark.django_db


class TestCreateProvider:
    def test_stores_encrypted_key_and_starts_inactive(self) -> None:
        provider = services.create_provider(
            name="Qwen",
            provider_type=ProviderType.QWEN,
            base_url="https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
            model="qwen-plus",
            api_key="sk-qwen-segredo",
        )

        provider.refresh_from_db()
        assert provider.is_active is False
        assert "sk-qwen-segredo" not in provider.encrypted_api_key
        assert crypto.decrypt(provider.encrypted_api_key) == "sk-qwen-segredo"
        assert provider.json_mode is True
        assert provider.timeout_seconds == 60

    def test_plain_key_is_in_no_column(self) -> None:
        provider = services.create_provider(
            name="OpenAI",
            provider_type=ProviderType.OPENAI,
            base_url="https://api.openai.com/v1",
            model="gpt-4o-mini",
            api_key="sk-nunca-gravada",
        )

        row = AIProvider.objects.filter(pk=provider.pk).values().get()
        assert all("sk-nunca-gravada" not in str(value) for value in row.values())


class TestUpdateProvider:
    def test_blank_key_keeps_the_current_one(self) -> None:
        provider = AIProviderFactory()
        encrypted_before = provider.encrypted_api_key

        services.update_provider(provider=provider, api_key="", model="gpt-4o")

        provider.refresh_from_db()
        assert provider.model == "gpt-4o"
        assert provider.encrypted_api_key == encrypted_before
        assert crypto.decrypt(provider.encrypted_api_key) == PLAIN_API_KEY

    def test_new_key_replaces_the_current_one(self) -> None:
        provider = AIProviderFactory()

        services.update_provider(provider=provider, api_key="sk-nova")

        provider.refresh_from_db()
        assert crypto.decrypt(provider.encrypted_api_key) == "sk-nova"

    @pytest.mark.parametrize("field", ["is_active", "encrypted_api_key"])
    def test_rejects_fields_outside_the_editable_set(self, field) -> None:
        provider = AIProviderFactory()

        with pytest.raises(ValueError, match=field):
            services.update_provider(provider=provider, **{field: True})


class TestDeleteProvider:
    def test_deletes_inactive_provider(self) -> None:
        provider = AIProviderFactory()

        services.delete_provider(provider=provider)

        assert not AIProvider.objects.filter(pk=provider.pk).exists()

    def test_refuses_to_delete_the_active_provider(self) -> None:
        provider = AIProviderFactory(is_active=True)

        with pytest.raises(services.ActiveProviderDeletionError):
            services.delete_provider(provider=provider)

        assert AIProvider.objects.filter(pk=provider.pk).exists()


class TestActivateProvider:
    def test_switches_the_active_provider(self) -> None:
        previous = AIProviderFactory(is_active=True)
        provider = AIProviderFactory()

        services.activate_provider(provider=provider)

        previous.refresh_from_db()
        provider.refresh_from_db()
        assert previous.is_active is False
        assert provider.is_active is True

    def test_activating_the_active_provider_keeps_it_active(self) -> None:
        provider = AIProviderFactory(is_active=True)

        services.activate_provider(provider=provider)

        assert AIProvider.objects.get(is_active=True) == provider

    def test_failure_rolls_back_the_deactivation(self, monkeypatch) -> None:
        previous = AIProviderFactory(is_active=True)
        provider = AIProviderFactory()

        def fail(*args, **kwargs):
            raise RuntimeError("falha simulada")

        monkeypatch.setattr(provider, "save", fail)

        with pytest.raises(RuntimeError):
            services.activate_provider(provider=provider)

        previous.refresh_from_db()
        assert previous.is_active is True


class TestGetActiveSettings:
    def test_returns_none_without_active_provider(self) -> None:
        AIProviderFactory(is_active=False)

        assert services.get_active_settings() is None

    def test_builds_llm_settings_from_the_active_provider(self) -> None:
        AIProviderFactory(
            is_active=True,
            base_url="https://api.groq.com/openai/v1",
            model="llama-3.1-8b-instant",
            json_mode=False,
            timeout_seconds=30,
            price_input_per_million=Decimal("0.05"),
            price_output_per_million=Decimal("0.08"),
        )

        settings = services.get_active_settings()

        assert isinstance(settings, ia.LLMSettings)
        assert settings.base_url == "https://api.groq.com/openai/v1"
        assert settings.api_key.get_secret_value() == PLAIN_API_KEY
        assert settings.model == "llama-3.1-8b-instant"
        assert settings.json_mode is False
        assert settings.timeout_seconds == 30
        assert settings.price_input_per_million == Decimal("0.05")
        assert settings.price_output_per_million == Decimal("0.08")
        assert PLAIN_API_KEY not in repr(settings)

    def test_changed_encryption_key_raises_clear_error(self, settings) -> None:
        AIProviderFactory(is_active=True)
        settings.AI_ENCRYPTION_KEY = Fernet.generate_key().decode()

        with pytest.raises(crypto.EncryptionKeyError):
            services.get_active_settings()


def _connection_check(**overrides) -> SimpleNamespace:
    # mesmo formato de `ia.check_connection`, sem importar o submódulo interno do pacote
    values = {"model": "gpt-4o-mini", "latency_ms": 120, "input_tokens": 9, "output_tokens": 1}
    return SimpleNamespace(**{**values, **overrides})


class TestBuildSettings:
    def test_uses_the_provider_timeout_by_default(self) -> None:
        provider = AIProviderFactory(timeout_seconds=45)

        assert services.build_settings(provider).timeout_seconds == 45

    def test_timeout_override_replaces_the_provider_one(self) -> None:
        provider = AIProviderFactory(timeout_seconds=45)

        settings = services.build_settings(provider, timeout_seconds=10)

        assert settings.timeout_seconds == 10
        assert settings.api_key.get_secret_value() == PLAIN_API_KEY


class TestGetApiKeyLast4:
    def test_returns_the_last_four_characters(self) -> None:
        provider = AIProviderFactory()

        assert services.get_api_key_last4(provider) == PLAIN_API_KEY[-4:]

    def test_masks_a_short_key_entirely(self) -> None:
        provider = AIProviderFactory(encrypted_api_key=crypto.encrypt("sk-1234"))

        assert services.get_api_key_last4(provider) == "****"

    def test_unreadable_key_returns_none(self, settings) -> None:
        provider = AIProviderFactory()
        settings.AI_ENCRYPTION_KEY = Fernet.generate_key().decode()

        assert services.get_api_key_last4(provider) is None


class TestCheckProviderConnection:
    def test_calls_ia_with_the_short_timeout(self, monkeypatch) -> None:
        provider = AIProviderFactory(timeout_seconds=60)
        received = {}

        def fake_check(settings):
            received["settings"] = settings
            return _connection_check(model="gpt-4o-mini-2024")

        monkeypatch.setattr(ia, "check_connection", fake_check)

        result = services.check_provider_connection(provider=provider)

        assert result == services.ConnectionResult(
            model="gpt-4o-mini-2024", latency_ms=120, input_tokens=9, output_tokens=1
        )
        assert received["settings"].timeout_seconds == services.CHECK_TIMEOUT_SECONDS
        assert received["settings"].model == provider.model

    def test_temporary_error_becomes_unavailable(self, monkeypatch) -> None:
        provider = AIProviderFactory()

        def fail(settings):
            raise ia.LLMTemporaryError("Request timed out.")

        monkeypatch.setattr(ia, "check_connection", fail)

        with pytest.raises(services.ProviderUnavailableError, match="indisponível"):
            services.check_provider_connection(provider=provider)

    def test_permanent_error_becomes_request_error_without_the_key(self, monkeypatch) -> None:
        provider = AIProviderFactory()

        def fail(settings):
            raise ia.LLMPermanentError(f"chave {PLAIN_API_KEY} recusada")

        monkeypatch.setattr(ia, "check_connection", fail)

        with pytest.raises(services.ProviderRequestError) as excinfo:
            services.check_provider_connection(provider=provider)

        assert PLAIN_API_KEY not in str(excinfo.value)
        assert "chave *** recusada" in str(excinfo.value)
        assert excinfo.value.__cause__ is None

    def test_invalid_stored_configuration_becomes_request_error(self, monkeypatch) -> None:
        # `LLMSettings` recusa o modelo vazio com `LLMPermanentError`, antes de chamar o `ia`
        provider = AIProviderFactory(model="")
        monkeypatch.setattr(ia, "check_connection", lambda settings: pytest.fail("chamou o ia"))

        with pytest.raises(services.ProviderRequestError, match="model"):
            services.check_provider_connection(provider=provider)

    def test_unreadable_key_raises_encryption_error(self, settings) -> None:
        provider = AIProviderFactory()
        settings.AI_ENCRYPTION_KEY = Fernet.generate_key().decode()

        with pytest.raises(crypto.EncryptionKeyError):
            services.check_provider_connection(provider=provider)


class TestListProviderModels:
    def test_returns_the_models_from_ia(self, monkeypatch) -> None:
        provider = AIProviderFactory()
        received = {}

        def fake_list(settings):
            received["settings"] = settings
            return ["gpt-4o", "gpt-4o-mini"]

        monkeypatch.setattr(ia, "list_models", fake_list)

        assert services.list_provider_models(provider=provider) == ["gpt-4o", "gpt-4o-mini"]
        assert received["settings"].timeout_seconds == services.CHECK_TIMEOUT_SECONDS

    def test_permanent_error_becomes_request_error(self, monkeypatch) -> None:
        provider = AIProviderFactory()

        def fail(settings):
            raise ia.LLMPermanentError("O provedor de IA recusou a chave de API.")

        monkeypatch.setattr(ia, "list_models", fail)

        with pytest.raises(services.ProviderRequestError, match="recusou a chave"):
            services.list_provider_models(provider=provider)
