import pytest
from rest_framework.test import APIClient

from core import services

pytestmark = pytest.mark.django_db


@pytest.fixture
def client() -> APIClient:
    return APIClient()


def test_health_ok_when_database_and_redis_are_up(client: APIClient, monkeypatch) -> None:
    monkeypatch.setattr(services, "check_database", lambda: True)
    monkeypatch.setattr(services, "check_redis", lambda: True)

    response = client.get("/api/v1/health/")

    assert response.status_code == 200
    assert response.data == {"status": "ok", "checks": {"database": True, "redis": True}}


def test_health_unavailable_when_redis_is_down(client: APIClient, monkeypatch) -> None:
    monkeypatch.setattr(services, "check_database", lambda: True)
    monkeypatch.setattr(services, "check_redis", lambda: False)

    response = client.get("/api/v1/health/")

    assert response.status_code == 503
    assert response.data["status"] == "unavailable"
    assert response.data["checks"] == {"database": True, "redis": False}


def test_health_is_public(client: APIClient, monkeypatch) -> None:
    monkeypatch.setattr(services, "check_database", lambda: True)
    monkeypatch.setattr(services, "check_redis", lambda: True)

    response = client.get("/api/v1/health/")

    assert response.status_code != 401


def test_check_database_returns_true_against_real_connection() -> None:
    assert services.check_database() is True


def test_check_database_returns_false_when_connection_fails(monkeypatch) -> None:
    from django.db.utils import OperationalError

    class _BrokenConnection:
        def cursor(self):
            raise OperationalError("conexão recusada")

    monkeypatch.setattr(services, "connections", {"default": _BrokenConnection()})

    assert services.check_database() is False


def test_check_redis_returns_false_for_unreachable_url(settings) -> None:
    settings.REDIS_URL = "redis://localhost:1/0"
    assert services.check_redis() is False
