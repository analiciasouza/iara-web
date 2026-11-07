import pytest

from .factories import LessonPlanFactory

pytestmark = pytest.mark.django_db


def test_str_shows_title_and_teacher_email() -> None:
    lesson_plan = LessonPlanFactory(title="Frações equivalentes")

    assert str(lesson_plan) == f"Frações equivalentes ({lesson_plan.teacher.email})"


def test_generation_str_shows_title_and_version() -> None:
    lesson_plan = LessonPlanFactory(title="Frações")

    assert str(lesson_plan.generations.get()) == "Frações v1"
