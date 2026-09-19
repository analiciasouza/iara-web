from datetime import timedelta

import factory
from django.utils import timezone
from factory.django import DjangoModelFactory

from accounts.tests.factories import UserFactory
from schedule.models import Activity, Lesson


class LessonFactory(DjangoModelFactory):
    class Meta:
        model = Lesson

    teacher = factory.SubFactory(UserFactory)
    lesson_plan = None
    title = factory.Sequence(lambda n: f"Aula {n}")
    subject = "Matemática"
    starts_at = factory.LazyFunction(lambda: timezone.now() + timedelta(days=1))
    ends_at = factory.LazyFunction(lambda: timezone.now() + timedelta(days=1, hours=1))
    location = ""
    is_canceled = False


class ActivityFactory(DjangoModelFactory):
    class Meta:
        model = Activity

    teacher = factory.SubFactory(UserFactory)
    lesson = None
    title = factory.Sequence(lambda n: f"Atividade {n}")
    description = ""
    starts_at = factory.LazyFunction(lambda: timezone.now() + timedelta(days=1))
    is_done = False
