import factory
from factory.django import DjangoModelFactory

from accounts.tests.factories import UserFactory
from lesson_plans.models import LessonPlan, PlanStatus


class LessonPlanFactory(DjangoModelFactory):
    class Meta:
        model = LessonPlan

    teacher = factory.SubFactory(UserFactory)
    title = factory.Sequence(lambda n: f"Plano {n}")
    subject = "Matemática"
    grade = "7º ano"
    topic = "Frações"
    duration_minutes = 50
    notes = ""
    status = PlanStatus.PENDING
