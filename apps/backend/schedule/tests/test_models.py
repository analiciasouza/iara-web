import pytest
from django.db import IntegrityError, transaction
from django.utils import timezone

from .factories import ActivityFactory, LessonFactory

pytestmark = pytest.mark.django_db


def test_lesson_str_shows_title_and_teacher_email() -> None:
    lesson = LessonFactory(title="Frações equivalentes")

    assert str(lesson) == f"Frações equivalentes ({lesson.teacher.email})"


def test_activity_str_shows_title_and_teacher_email() -> None:
    activity = ActivityFactory(title="Corrigir provas")

    assert str(activity) == f"Corrigir provas ({activity.teacher.email})"


def test_lesson_ends_at_must_be_after_starts_at_at_db_level() -> None:
    now = timezone.now()

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            LessonFactory(starts_at=now, ends_at=now)
