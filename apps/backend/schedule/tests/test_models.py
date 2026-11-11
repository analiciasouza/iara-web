from datetime import timedelta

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


def test_activity_remind_at_follows_starts_at_and_lead() -> None:
    starts_at = timezone.now() + timedelta(days=10)

    activity = ActivityFactory(starts_at=starts_at, reminder_lead_minutes=1_440)

    assert activity.remind_at == starts_at - timedelta(days=1)


def test_activity_save_with_update_fields_keeps_remind_at_in_sync() -> None:
    activity = ActivityFactory()
    new_starts_at = activity.starts_at + timedelta(days=2)

    activity.starts_at = new_starts_at
    activity.save(update_fields=["starts_at"])
    activity.refresh_from_db()

    assert activity.remind_at == new_starts_at - timedelta(minutes=30)


def test_activity_save_with_unrelated_update_fields_does_not_touch_remind_at() -> None:
    activity = ActivityFactory()
    original_remind_at = activity.remind_at

    activity.title = "Outro título"
    activity.save(update_fields=["title"])
    activity.refresh_from_db()

    assert activity.remind_at == original_remind_at
