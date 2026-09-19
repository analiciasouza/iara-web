import factory
from factory.django import DjangoModelFactory

from accounts.tests.factories import UserFactory
from notifications.models import Platform, PushDevice


class PushDeviceFactory(DjangoModelFactory):
    class Meta:
        model = PushDevice

    user = factory.SubFactory(UserFactory)
    expo_token = factory.Sequence(lambda n: f"ExponentPushToken[token-{n}]")
    platform = Platform.ANDROID
    is_active = True
