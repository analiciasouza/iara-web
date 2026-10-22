import pytest
from django.contrib.auth.tokens import default_token_generator
from django.core.cache import cache
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework.test import APIClient

from accounts import tasks
from accounts.models import User

from .factories import AdminUserFactory, UserFactory

RESET_URL = "/api/v1/auth/password/reset/"
CONFIRM_URL = "/api/v1/auth/password/reset/confirm/"
NEW_PASSWORD = "Nova-senha-1"

pytestmark = pytest.mark.django_db


@pytest.fixture(autouse=True)
def _clear_throttle_history():
    # O throttle guarda o histórico no cache, que sobrevive entre os testes.
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def client() -> APIClient:
    return APIClient()


@pytest.fixture
def enqueued(monkeypatch) -> list[tuple[str, str]]:
    calls: list[tuple[str, str]] = []
    monkeypatch.setattr(
        tasks.send_password_email_task,
        "delay",
        lambda user_id, kind: calls.append((user_id, kind)),
    )
    return calls


def reset_link(user: User) -> dict[str, str]:
    return {
        "uid": urlsafe_base64_encode(force_bytes(user.pk)),
        "token": default_token_generator.make_token(user),
    }


class TestPasswordResetRequest:
    def test_known_email_returns_204_and_sends_the_link(
        self, client, django_capture_on_commit_callbacks, enqueued
    ) -> None:
        user = UserFactory(email="ana@escola.com")

        with django_capture_on_commit_callbacks(execute=True):
            response = client.post(RESET_URL, {"email": "ana@escola.com"})

        assert response.status_code == 204
        assert enqueued == [(str(user.pk), "reset")]

    def test_unknown_email_returns_the_same_204(
        self, client, django_capture_on_commit_callbacks, enqueued
    ) -> None:
        with django_capture_on_commit_callbacks(execute=True):
            response = client.post(RESET_URL, {"email": "ninguem@escola.com"})

        assert response.status_code == 204
        assert enqueued == []

    def test_invalid_email_is_a_validation_error(self, client) -> None:
        response = client.post(RESET_URL, {"email": "nao-e-email"})

        assert response.status_code == 400
        assert response.data["error"]["details"]["email"] == ["Informe um e-mail válido."]

    def test_ignores_an_expired_access_token(self, client, enqueued) -> None:
        client.credentials(HTTP_AUTHORIZATION="Bearer token-vencido")

        response = client.post(RESET_URL, {"email": "ana@escola.com"})

        assert response.status_code == 204

    def test_too_many_requests_are_rate_limited(self, client, enqueued) -> None:
        for _ in range(5):
            client.post(RESET_URL, {"email": "ana@escola.com"})

        response = client.post(RESET_URL, {"email": "ana@escola.com"})

        assert response.status_code == 429
        assert response.data["error"]["code"] == "RATE_LIMITED"


class TestPasswordResetConfirm:
    def test_sets_the_password_and_allows_login(self, client) -> None:
        user = UserFactory(email="ana@escola.com")

        response = client.post(CONFIRM_URL, {**reset_link(user), "new_password": NEW_PASSWORD})

        assert response.status_code == 204
        login = client.post(
            "/api/v1/auth/token/", {"email": "ana@escola.com", "password": NEW_PASSWORD}
        )
        assert login.status_code == 200

    def test_invalid_link_is_a_validation_error_on_token(self, client) -> None:
        user = UserFactory()

        response = client.post(
            CONFIRM_URL,
            {**reset_link(user), "token": "errado", "new_password": NEW_PASSWORD},
        )

        assert response.status_code == 400
        assert response.data["error"]["details"]["token"] == [
            "Link inválido ou expirado. Peça um novo e-mail."
        ]

    def test_password_outside_the_policy_names_the_field(self, client) -> None:
        user = UserFactory()

        response = client.post(CONFIRM_URL, {**reset_link(user), "new_password": "curta"})

        assert response.status_code == 400
        assert "new_password" in response.data["error"]["details"]

    def test_missing_fields_are_validation_errors(self, client) -> None:
        response = client.post(CONFIRM_URL, {})

        assert response.status_code == 400
        details = response.data["error"]["details"]
        assert details["uid"] == ["Link incompleto."]
        assert details["token"] == ["Link incompleto."]
        assert details["new_password"] == ["Informe a nova senha."]


class TestTeacherCreationInvite:
    def test_admin_creating_a_teacher_sends_the_invite(
        self, django_capture_on_commit_callbacks, enqueued
    ) -> None:
        client = APIClient()
        client.force_authenticate(user=AdminUserFactory())

        with django_capture_on_commit_callbacks(execute=True):
            response = client.post(
                "/api/v1/teachers/", {"email": "novo@escola.com", "name": "Novo"}
            )

        teacher = User.objects.get(email="novo@escola.com")
        assert response.status_code == 201
        assert teacher.has_usable_password() is False
        assert enqueued == [(str(teacher.pk), "invite")]
