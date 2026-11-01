import pytest

from .factories import LessonPlanFactory, LessonPlanFeedbackFactory

pytestmark = pytest.mark.django_db


def test_str_shows_title_and_teacher_email() -> None:
    lesson_plan = LessonPlanFactory(title="Frações equivalentes")

    assert str(lesson_plan) == f"Frações equivalentes ({lesson_plan.teacher.email})"


def test_feedback_str_shows_rating_and_plan() -> None:
    feedback = LessonPlanFeedbackFactory(rating="NEGATIVE")

    assert str(feedback) == f"Ruim ({feedback.lesson_plan_id})"
