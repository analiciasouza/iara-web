import factory
from factory.django import DjangoModelFactory

from accounts.tests.factories import UserFactory
from lesson_plans.models import LessonPlan, LessonPlanGeneration, PlanStatus


class LessonPlanFactory(DjangoModelFactory):
    """Cria também a versão 1, com o mesmo status e conteúdo do plano, como na API."""

    class Meta:
        model = LessonPlan
        skip_postgeneration_save = True

    teacher = factory.SubFactory(UserFactory)
    title = factory.Sequence(lambda n: f"Plano {n}")
    subject = "Matemática"
    grade = "7º ano"
    topic = "Frações"
    duration_minutes = 50
    notes = ""
    status = PlanStatus.PENDING

    @factory.post_generation
    def first_generation(obj, create, extracted, **kwargs):
        if create:
            LessonPlanGeneration.objects.create(
                lesson_plan=obj, version=1, status=obj.status, content=obj.content
            )


class LessonPlanGenerationFactory(DjangoModelFactory):
    class Meta:
        model = LessonPlanGeneration

    lesson_plan = factory.SubFactory(LessonPlanFactory)
    version = factory.Sequence(lambda n: n + 2)
    status = PlanStatus.COMPLETED
