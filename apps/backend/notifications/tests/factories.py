import factory
from factory.django import DjangoModelFactory

from accounts.tests.factories import UserFactory
from notifications.models import Notification, NotificationKind, Platform, PushDevice


class PushDeviceFactory(DjangoModelFactory):
    class Meta:
        model = PushDevice

    user = factory.SubFactory(UserFactory)
    expo_token = factory.Sequence(lambda n: f"ExponentPushToken[token-{n}]")
    platform = Platform.ANDROID
    is_active = True


class NotificationFactory(DjangoModelFactory):
    class Meta:
        model = Notification

    user = factory.SubFactory(UserFactory)
    kind = NotificationKind.ACTIVITY_REMINDER
    title = "Lembrete de atividade"
    message = factory.Sequence(lambda n: f"Atividade {n}")
