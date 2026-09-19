import pytest
from django.db import IntegrityError, transaction

from .factories import PushDeviceFactory

pytestmark = pytest.mark.django_db


def test_push_device_str_shows_email_and_platform() -> None:
    device = PushDeviceFactory(platform="ANDROID")

    assert str(device) == f"{device.user.email} (ANDROID)"


def test_expo_token_is_unique_globally() -> None:
    PushDeviceFactory(expo_token="dup-token")

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            PushDeviceFactory(expo_token="dup-token")
