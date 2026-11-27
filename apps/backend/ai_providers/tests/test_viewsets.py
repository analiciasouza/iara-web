import json
from types import SimpleNamespace

import ia
import pytest
from cryptography.fernet import Fernet
from rest_framework.test import APIClient

from accounts.tests.factories import AdminUserFactory, UserFactory
from ai_providers import crypto
from ai_providers.models import AIProvider, ProviderType

from .factories import PLAIN_API_KEY, AIProviderFactory

pytestmark = pytest.mark.django_db

URL = "/api/v1/ai/providers/"
NEW_API_KEY = "sk-new-secret-key-9876"


def detail_url(provider: AIProvider, suffix: str = "") -> str:
    return f"{URL}{provider.pk}/{suffix}"


def assert_no_secret(response, *secrets: str) -> None:
    """A chave não pode aparecer em lugar nenhum do corpo — nem em erro, nem aninhada."""
    body = json.dumps(response.json())
    assert "encrypted_api_key" not in body
    for secret in secrets:
        assert secret not in body


@pytest.fixture
def admin_client() -> APIClient:
    client = APIClient()
    client.force_authenticate(user=AdminUserFactory())
    return client


@pytest.fixture
def teacher_client() -> APIClient:
    client = APIClient()
    client.force_authenticate(user=UserFactory())
    return client


def create_payload(**overrides) -> dict:
    payload = {
        "name": "Groq",
        "provider_type": ProviderType.GROQ,
        "base_url": "https://api.groq.com/openai/v1",
        "model": "llama-3.1-8b-instant",
        "api_key": NEW_API_KEY,
    }
    return {**payload, **overrides}


class TestPermissions:
    @pytest.mark.parametrize(
        ("method", "suffix"),
        [
            ("get", ""),
            ("post", ""),
            ("get", "{id}/"),
            ("patch", "{id}/"),
            ("delete", "{id}/"),
            ("post", "{id}/activate/"),
            ("post", "{id}/test/"),
            ("get", "{id}/models/"),
        ],
    )
    def test_anonymous_gets_401(self, method, suffix) -> None:
        provider = AIProviderFactory()

        response = getattr(APIClient(), method)(URL + suffix.format(id=provider.pk))

        assert response.status_code == 401
        assert response.json()["error"]["code"] == "UNAUTHENTICATED"

    @pytest.mark.parametrize(
        ("method", "suffix"),
        [
            ("get", ""),
            ("post", ""),
            ("get", "{id}/"),
            ("patch", "{id}/"),
            ("delete", "{id}/"),
            ("post", "{id}/activate/"),
            ("post", "{id}/test/"),
            ("get", "{id}/models/"),
        ],
    )
    def test_teacher_gets_403_like_teachers_endpoint(self, teacher_client, method, suffix) -> None:
        provider = AIProviderFactory(is_active=True)

        response = getattr(teacher_client, method)(URL + suffix.format(id=provider.pk))

        assert response.status_code == 403
        assert response.json()["error"]["code"] == "FORBIDDEN"
        provider.refresh_from_db()
        assert provider.is_active is True

    def test_put_is_not_allowed(self, admin_client) -> None:
        provider = AIProviderFactory()

        response = admin_client.put(detail_url(provider), create_payload(), format="json")

        assert response.status_code == 405


class TestList:
    def test_lists_paginated_without_the_key(self, admin_client) -> None:
        AIProviderFactory(name="B")
        AIProviderFactory(name="A", is_active=True)

        response = admin_client.get(URL)

        assert response.status_code == 200
        data = response.json()
        assert data["count"] == 2
        assert [item["name"] for item in data["results"]] == ["A", "B"]
        assert data["results"][0]["is_active"] is True
        assert data["results"][0]["api_key_last4"] == PLAIN_API_KEY[-4:]
        assert "api_key" not in data["results"][0]
        assert_no_secret(response, PLAIN_API_KEY)

    def test_active_comes_first_even_if_last_by_name(self, admin_client) -> None:
        AIProviderFactory(name="B")
        AIProviderFactory(name="Z", is_active=True)
        AIProviderFactory(name="A")

        response = admin_client.get(URL)

        assert [item["name"] for item in response.json()["results"]] == ["Z", "A", "B"]

    def test_unreadable_key_does_not_break_the_list(self, admin_client, settings) -> None:
        AIProviderFactory()
        settings.AI_ENCRYPTION_KEY = Fernet.generate_key().decode()

        response = admin_client.get(URL)

        assert response.status_code == 200
        assert response.json()["results"][0]["api_key_last4"] is None


class TestCreate:
    def test_creates_inactive_with_encrypted_key(self, admin_client) -> None:
        response = admin_client.post(URL, create_payload(), format="json")

        assert response.status_code == 201
        data = response.json()
        assert data["is_active"] is False
        assert data["json_mode"] is True
        assert data["timeout_seconds"] == 60
        assert data["api_key_last4"] == NEW_API_KEY[-4:]
        assert_no_secret(response, NEW_API_KEY)
        provider = AIProvider.objects.get(pk=data["id"])
        assert crypto.decrypt(provider.encrypted_api_key) == NEW_API_KEY

    def test_api_key_is_required(self, admin_client) -> None:
        payload = create_payload()
        del payload["api_key"]

        response = admin_client.post(URL, payload, format="json")

        assert response.status_code == 400
        assert response.json()["error"]["code"] == "VALIDATION"
        assert "api_key" in response.json()["error"]["details"]

    @pytest.mark.parametrize("timeout", [0, 601])
    def test_rejects_timeout_out_of_range(self, admin_client, timeout) -> None:
        response = admin_client.post(URL, create_payload(timeout_seconds=timeout), format="json")

        assert response.status_code == 400
        assert "timeout_seconds" in response.json()["error"]["details"]

    def test_is_active_in_payload_is_ignored(self, admin_client) -> None:
        response = admin_client.post(URL, create_payload(is_active=True), format="json")

        assert response.status_code == 201
        assert response.json()["is_active"] is False

    def test_missing_encryption_key_returns_clear_error(self, admin_client, settings) -> None:
        settings.AI_ENCRYPTION_KEY = ""

        response = admin_client.post(URL, create_payload(), format="json")

        assert response.status_code == 500
        error = response.json()["error"]
        assert error["code"] == "INTERNAL_ERROR"
        assert "AI_ENCRYPTION_KEY" in error["message"]
        assert_no_secret(response, NEW_API_KEY)
        assert not AIProvider.objects.exists()


class TestRetrieve:
    def test_returns_the_provider_without_the_key(self, admin_client) -> None:
        provider = AIProviderFactory()

        response = admin_client.get(detail_url(provider))

        assert response.status_code == 200
        assert response.json()["id"] == str(provider.pk)
        assert_no_secret(response, PLAIN_API_KEY)

    def test_unknown_id_returns_404(self, admin_client) -> None:
        response = admin_client.get(f"{URL}00000000-0000-0000-0000-000000000000/")

        assert response.status_code == 404
        assert response.json()["error"]["code"] == "NOT_FOUND"


class TestPartialUpdate:
    def test_without_key_keeps_the_current_one(self, admin_client) -> None:
        provider = AIProviderFactory()
        encrypted_before = provider.encrypted_api_key

        response = admin_client.patch(detail_url(provider), {"model": "gpt-4o"}, format="json")

        assert response.status_code == 200
        assert response.json()["model"] == "gpt-4o"
        provider.refresh_from_db()
        assert provider.encrypted_api_key == encrypted_before

    def test_blank_key_keeps_the_current_one(self, admin_client) -> None:
        provider = AIProviderFactory()

        response = admin_client.patch(detail_url(provider), {"api_key": ""}, format="json")

        assert response.status_code == 200
        provider.refresh_from_db()
        assert crypto.decrypt(provider.encrypted_api_key) == PLAIN_API_KEY

    def test_new_key_replaces_the_current_one(self, admin_client) -> None:
        provider = AIProviderFactory()

        response = admin_client.patch(detail_url(provider), {"api_key": NEW_API_KEY}, format="json")

        assert response.status_code == 200
        assert response.json()["api_key_last4"] == NEW_API_KEY[-4:]
        assert_no_secret(response, NEW_API_KEY, PLAIN_API_KEY)
        provider.refresh_from_db()
        assert crypto.decrypt(provider.encrypted_api_key) == NEW_API_KEY

    def test_cannot_activate_through_patch(self, admin_client) -> None:
        provider = AIProviderFactory()

        response = admin_client.patch(detail_url(provider), {"is_active": True}, format="json")

        assert response.status_code == 200
        provider.refresh_from_db()
        assert provider.is_active is False

    def test_invalid_field_returns_validation(self, admin_client) -> None:
        provider = AIProviderFactory()

        response = admin_client.patch(
            detail_url(provider), {"provider_type": "inexistente"}, format="json"
        )

        assert response.status_code == 400
        assert "provider_type" in response.json()["error"]["details"]


class TestDestroy:
    def test_deletes_inactive_provider(self, admin_client) -> None:
        provider = AIProviderFactory()

        response = admin_client.delete(detail_url(provider))

        assert response.status_code == 204
        assert not AIProvider.objects.filter(pk=provider.pk).exists()

    def test_active_provider_is_blocked(self, admin_client) -> None:
        provider = AIProviderFactory(is_active=True)

        response = admin_client.delete(detail_url(provider))

        assert response.status_code == 400
        error = response.json()["error"]
        assert error["code"] == "VALIDATION"
        assert error["details"] == {
            "is_active": ["Não é possível apagar o modelo de IA ativo. Ative outro antes."]
        }
        assert AIProvider.objects.filter(pk=provider.pk).exists()


class TestActivate:
    def test_switches_the_active_provider(self, admin_client) -> None:
        previous = AIProviderFactory(is_active=True)
        provider = AIProviderFactory()

        response = admin_client.post(detail_url(provider, "activate/"))

        assert response.status_code == 200
        assert response.json()["id"] == str(provider.pk)
        assert response.json()["is_active"] is True
        assert_no_secret(response, PLAIN_API_KEY)
        previous.refresh_from_db()
        assert previous.is_active is False
        assert AIProvider.objects.get(is_active=True) == provider


class TestConnectionTest:
    def test_returns_model_latency_and_tokens(self, admin_client, monkeypatch) -> None:
        provider = AIProviderFactory()
        result = SimpleNamespace(
            model="gpt-4o-mini-2024", latency_ms=230, input_tokens=9, output_tokens=1
        )
        monkeypatch.setattr(ia, "check_connection", lambda settings: result)

        response = admin_client.post(detail_url(provider, "test/"))

        assert response.status_code == 200
        assert response.json() == {
            "model": "gpt-4o-mini-2024",
            "latency_ms": 230,
            "input_tokens": 9,
            "output_tokens": 1,
        }

    def test_permanent_error_returns_400_without_the_key(self, admin_client, monkeypatch) -> None:
        provider = AIProviderFactory()

        def fail(settings):
            raise ia.LLMPermanentError(f"Error code: 401 - invalid key {PLAIN_API_KEY}")

        monkeypatch.setattr(ia, "check_connection", fail)

        response = admin_client.post(detail_url(provider, "test/"))

        assert response.status_code == 400
        error = response.json()["error"]
        assert error["code"] == "VALIDATION"
        assert error["message"].startswith("Não foi possível usar o provedor de IA:")
        assert error["details"] == {}
        assert_no_secret(response, PLAIN_API_KEY)

    def test_temporary_error_returns_503(self, admin_client, monkeypatch) -> None:
        provider = AIProviderFactory()

        def fail(settings):
            raise ia.LLMTemporaryError("Request timed out.")

        monkeypatch.setattr(ia, "check_connection", fail)

        response = admin_client.post(detail_url(provider, "test/"))

        assert response.status_code == 503
        error = response.json()["error"]
        assert error["code"] == "INTERNAL_ERROR"
        assert error["message"] == (
            "O provedor de IA não respondeu a tempo ou está indisponível. "
            "Tente novamente em instantes."
        )

    def test_unreadable_key_returns_clear_error(self, admin_client, settings) -> None:
        provider = AIProviderFactory()
        settings.AI_ENCRYPTION_KEY = Fernet.generate_key().decode()

        response = admin_client.post(detail_url(provider, "test/"))

        assert response.status_code == 500
        error = response.json()["error"]
        assert error["code"] == "INTERNAL_ERROR"
        assert "AI_ENCRYPTION_KEY" in error["message"]


class TestModels:
    def test_returns_the_model_list(self, admin_client, monkeypatch) -> None:
        provider = AIProviderFactory()
        monkeypatch.setattr(ia, "list_models", lambda settings: ["gpt-4o", "gpt-4o-mini"])

        response = admin_client.get(detail_url(provider, "models/"))

        assert response.status_code == 200
        assert response.json() == {"models": ["gpt-4o", "gpt-4o-mini"]}

    def test_permanent_error_returns_400(self, admin_client, monkeypatch) -> None:
        provider = AIProviderFactory()

        def fail(settings):
            raise ia.LLMPermanentError("O provedor de IA recusou a chave de API.")

        monkeypatch.setattr(ia, "list_models", fail)

        response = admin_client.get(detail_url(provider, "models/"))

        assert response.status_code == 400
        assert response.json()["error"]["message"] == (
            "Não foi possível usar o provedor de IA: O provedor de IA recusou a chave de API."
        )

    def test_temporary_error_returns_503(self, admin_client, monkeypatch) -> None:
        provider = AIProviderFactory()

        def fail(settings):
            raise ia.LLMTemporaryError("Connection error.")

        monkeypatch.setattr(ia, "list_models", fail)

        response = admin_client.get(detail_url(provider, "models/"))

        assert response.status_code == 503
        assert response.json()["error"]["code"] == "INTERNAL_ERROR"
        assert_no_secret(response, PLAIN_API_KEY)
