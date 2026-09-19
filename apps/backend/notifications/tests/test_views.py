import pytest
from rest_framework.test import APIClient

from accounts.tests.factories import UserFactory
from notifications.models import Platform, PushDevice

from .factories import PushDeviceFactory

pytestmark = pytest.mark.django_db


def authenticated_client(user) -> APIClient:
    client = APIClient()
    client.force_authenticate(user=user)
    return client


class TestPushDeviceViewSetAuthentication:
    def test_anonymous_gets_401_on_register(self) -> None:
        response = APIClient().post(
            "/api/v1/notifications/devices/", {"expo_token": "tok-1", "platform": Platform.IOS}
        )

        assert response.status_code == 401
        assert response.data["error"]["code"] == "UNAUTHENTICATED"


class TestPushDeviceViewSetCreate:
    def test_registers_device_for_authenticated_user(self) -> None:
        teacher = UserFactory()
        client = authenticated_client(teacher)

        response = client.post(
            "/api/v1/notifications/devices/",
            {"expo_token": "tok-1", "platform": Platform.ANDROID},
        )

        assert response.status_code == 201
        device = PushDevice.objects.get(expo_token="tok-1")
        assert device.user == teacher

    def test_invalid_platform_returns_validation_error(self) -> None:
        client = authenticated_client(UserFactory())

        response = client.post(
            "/api/v1/notifications/devices/",
            {"expo_token": "tok-1", "platform": "WINDOWS_PHONE"},
        )

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"


class TestPushDeviceViewSetDestroy:
    def test_owner_deactivates_own_device(self) -> None:
        device = PushDeviceFactory(is_active=True)
        client = authenticated_client(device.user)

        response = client.delete(f"/api/v1/notifications/devices/{device.id}/")

        assert response.status_code == 204
        device.refresh_from_db()
        assert device.is_active is False

    def test_deleting_another_users_device_returns_404(self) -> None:
        device = PushDeviceFactory()
        intruder = UserFactory()
        client = authenticated_client(intruder)

        response = client.delete(f"/api/v1/notifications/devices/{device.id}/")

        assert response.status_code == 404
        assert response.data["error"]["code"] == "NOT_FOUND"
