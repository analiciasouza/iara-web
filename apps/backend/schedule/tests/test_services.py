from datetime import timedelta
from uuid import uuid4

import pytest
from django.utils import timezone

from accounts.tests.factories import UserFactory
from lesson_plans.tests.factories import LessonPlanFactory
from schedule import services
from schedule.models import Lesson

from .factories import ActivityFactory, LessonFactory

pytestmark = pytest.mark.django_db


class TestCreateLesson:
    def test_creates_lesson_for_teacher(self) -> None:
        teacher = UserFactory()
        starts_at = timezone.now() + timedelta(days=1)
        ends_at = starts_at + timedelta(hours=1)

        lesson = services.create_lesson(
            teacher=teacher,
            title="Frações",
            subject="Matemática",
            starts_at=starts_at,
            ends_at=ends_at,
            location="Sala 3",
        )

        assert lesson.teacher == teacher
        assert lesson.lesson_plan is None

    def test_without_title_uses_the_subject(self) -> None:
        starts_at = timezone.now() + timedelta(days=1)

        lesson = services.create_lesson(
            teacher=UserFactory(),
            title="  ",
            subject=" Matemática ",
            starts_at=starts_at,
            ends_at=starts_at + timedelta(hours=1),
        )

        assert lesson.title == "Matemática"
        assert lesson.subject == " Matemática "

    def test_without_title_and_subject_raises(self) -> None:
        starts_at = timezone.now() + timedelta(days=1)

        with pytest.raises(services.MissingLessonTitleError):
            services.create_lesson(
                teacher=UserFactory(), starts_at=starts_at, ends_at=starts_at + timedelta(hours=1)
            )

        assert not Lesson.objects.exists()

    def test_keeps_class_group_apart_from_location(self) -> None:
        starts_at = timezone.now() + timedelta(days=1)

        lesson = services.create_lesson(
            teacher=UserFactory(),
            subject="Matemática",
            starts_at=starts_at,
            ends_at=starts_at + timedelta(hours=1),
            location="Sala 14",
            class_group="3º Médio B",
        )

        assert (lesson.location, lesson.class_group) == ("Sala 14", "3º Médio B")

    def test_links_own_lesson_plan(self) -> None:
        teacher = UserFactory()
        lesson_plan = LessonPlanFactory(teacher=teacher)
        starts_at = timezone.now() + timedelta(days=1)

        lesson = services.create_lesson(
            teacher=teacher,
            lesson_plan_id=lesson_plan.id,
            title="Frações",
            subject="Matemática",
            starts_at=starts_at,
            ends_at=starts_at + timedelta(hours=1),
            location="",
        )

        assert lesson.lesson_plan == lesson_plan

    def test_rejects_another_teachers_lesson_plan(self) -> None:
        teacher = UserFactory()
        other_teacher = UserFactory()
        lesson_plan = LessonPlanFactory(teacher=other_teacher)
        starts_at = timezone.now() + timedelta(days=1)

        with pytest.raises(services.InvalidLessonPlanReferenceError):
            services.create_lesson(
                teacher=teacher,
                lesson_plan_id=lesson_plan.id,
                title="Frações",
                subject="Matemática",
                starts_at=starts_at,
                ends_at=starts_at + timedelta(hours=1),
                location="",
            )

    def test_rejects_nonexistent_lesson_plan(self) -> None:
        teacher = UserFactory()
        starts_at = timezone.now() + timedelta(days=1)

        with pytest.raises(services.InvalidLessonPlanReferenceError):
            services.create_lesson(
                teacher=teacher,
                lesson_plan_id=uuid4(),
                title="Frações",
                subject="Matemática",
                starts_at=starts_at,
                ends_at=starts_at + timedelta(hours=1),
                location="",
            )


class TestUpdateLesson:
    def test_partial_update_changes_only_given_fields(self) -> None:
        lesson = LessonFactory(title="Original", subject="Matemática")

        updated = services.update_lesson(lesson=lesson, title="Atualizado")

        assert updated.title == "Atualizado"
        assert updated.subject == "Matemática"

    def test_cancel_lesson_via_update(self) -> None:
        lesson = LessonFactory(is_canceled=False)

        updated = services.update_lesson(lesson=lesson, is_canceled=True)

        assert updated.is_canceled is True

    def test_links_own_lesson_plan_on_update(self) -> None:
        teacher = UserFactory()
        lesson = LessonFactory(teacher=teacher)
        lesson_plan = LessonPlanFactory(teacher=teacher)

        updated = services.update_lesson(lesson=lesson, lesson_plan_id=lesson_plan.id)

        assert updated.lesson_plan == lesson_plan

    def test_rejects_another_teachers_lesson_plan_on_update(self) -> None:
        lesson = LessonFactory()
        other_lesson_plan = LessonPlanFactory()

        with pytest.raises(services.InvalidLessonPlanReferenceError):
            services.update_lesson(lesson=lesson, lesson_plan_id=other_lesson_plan.id)

    def test_unlinks_lesson_plan_when_set_to_none(self) -> None:
        teacher = UserFactory()
        lesson_plan = LessonPlanFactory(teacher=teacher)
        lesson = LessonFactory(teacher=teacher, lesson_plan=lesson_plan)

        updated = services.update_lesson(lesson=lesson, lesson_plan_id=None)

        assert updated.lesson_plan is None


class TestListLessons:
    def test_filters_by_period_and_teacher(self) -> None:
        teacher = UserFactory()
        other_teacher = UserFactory()
        now = timezone.now()
        inside = LessonFactory(
            teacher=teacher,
            starts_at=now + timedelta(days=1),
            ends_at=now + timedelta(days=1, hours=1),
        )
        LessonFactory(
            teacher=teacher,
            starts_at=now + timedelta(days=10),
            ends_at=now + timedelta(days=10, hours=1),
        )
        LessonFactory(
            teacher=other_teacher,
            starts_at=now + timedelta(days=1),
            ends_at=now + timedelta(days=1, hours=1),
        )

        result = services.list_lessons(
            teacher=teacher, starts_after=now, starts_before=now + timedelta(days=3)
        )

        assert list(result) == [inside]


class TestCreateActivity:
    def test_creates_activity_without_lesson(self) -> None:
        teacher = UserFactory()
        starts_at = timezone.now() + timedelta(days=1)

        activity = services.create_activity(
            teacher=teacher, title="Corrigir provas", starts_at=starts_at
        )

        assert activity.teacher == teacher
        assert activity.lesson is None

    def test_links_own_lesson(self) -> None:
        teacher = UserFactory()
        lesson = LessonFactory(teacher=teacher)
        starts_at = timezone.now() + timedelta(days=1)

        activity = services.create_activity(
            teacher=teacher, lesson_id=lesson.id, title="Corrigir provas", starts_at=starts_at
        )

        assert activity.lesson == lesson

    def test_rejects_another_teachers_lesson(self) -> None:
        teacher = UserFactory()
        other_lesson = LessonFactory()
        starts_at = timezone.now() + timedelta(days=1)

        with pytest.raises(services.InvalidLessonReferenceError):
            services.create_activity(
                teacher=teacher,
                lesson_id=other_lesson.id,
                title="Corrigir provas",
                starts_at=starts_at,
            )

    def test_rejects_nonexistent_lesson(self) -> None:
        teacher = UserFactory()
        starts_at = timezone.now() + timedelta(days=1)

        with pytest.raises(services.InvalidLessonReferenceError):
            services.create_activity(
                teacher=teacher, lesson_id=uuid4(), title="Corrigir provas", starts_at=starts_at
            )


class TestUpdateActivity:
    def test_complete_activity_via_update(self) -> None:
        activity = ActivityFactory(is_done=False)

        updated = services.update_activity(activity=activity, is_done=True)

        assert updated.is_done is True

    def test_links_own_lesson_on_update(self) -> None:
        teacher = UserFactory()
        activity = ActivityFactory(teacher=teacher)
        lesson = LessonFactory(teacher=teacher)

        updated = services.update_activity(activity=activity, lesson_id=lesson.id)

        assert updated.lesson == lesson

    def test_rejects_another_teachers_lesson_on_update(self) -> None:
        activity = ActivityFactory()
        other_lesson = LessonFactory()

        with pytest.raises(services.InvalidLessonReferenceError):
            services.update_activity(activity=activity, lesson_id=other_lesson.id)

    def test_rescheduling_rearms_the_reminder(self) -> None:
        activity = ActivityFactory(notified_at=timezone.now())

        updated = services.update_activity(
            activity=activity, starts_at=activity.starts_at + timedelta(days=1)
        )

        updated.refresh_from_db()
        assert updated.notified_at is None

    def test_changing_reminder_lead_rearms_the_reminder(self) -> None:
        activity = ActivityFactory(notified_at=timezone.now())

        updated = services.update_activity(activity=activity, reminder_lead_minutes=1_440)

        updated.refresh_from_db()
        assert updated.notified_at is None
        assert updated.remind_at == updated.starts_at - timedelta(days=1)

    def test_editing_title_keeps_reminder_already_sent(self) -> None:
        notified_at = timezone.now()
        activity = ActivityFactory(notified_at=notified_at)

        updated = services.update_activity(activity=activity, title="Novo título")

        updated.refresh_from_db()
        assert updated.notified_at == notified_at
