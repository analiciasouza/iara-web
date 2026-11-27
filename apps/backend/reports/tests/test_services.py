from datetime import UTC, datetime, timedelta

import pytest

from accounts.models import Role
from accounts.tests.factories import AdminUserFactory, UserFactory
from lesson_plans.models import LessonPlan, PlanStatus
from lesson_plans.tests.factories import LessonPlanFactory
from reports import services
from schedule.tests.factories import ActivityFactory, LessonFactory

pytestmark = pytest.mark.django_db


class TestSummary:
    def test_with_no_lesson_plans_success_rate_is_zero(self) -> None:
        result = services.summary()

        assert result == {
            "active_teachers": 0,
            "lesson_plans_generated": 0,
            "success_rate": 0.0,
        }

    def test_counts_total_lesson_plans_regardless_of_status(self) -> None:
        LessonPlanFactory(status=PlanStatus.COMPLETED)
        LessonPlanFactory(status=PlanStatus.FAILED)
        LessonPlanFactory(status=PlanStatus.PENDING)

        result = services.summary()

        assert result["lesson_plans_generated"] == 3

    def test_success_rate_rounds_to_one_decimal_with_mixed_status(self) -> None:
        LessonPlanFactory(status=PlanStatus.COMPLETED)
        LessonPlanFactory(status=PlanStatus.COMPLETED)
        LessonPlanFactory(status=PlanStatus.FAILED)

        result = services.summary()

        # 2/3 * 100 = 66.666... -> arredondado para 66.7
        assert result["success_rate"] == 66.7

    def test_success_rate_is_one_hundred_when_all_completed(self) -> None:
        LessonPlanFactory(status=PlanStatus.COMPLETED)
        LessonPlanFactory(status=PlanStatus.COMPLETED)

        result = services.summary()

        assert result["success_rate"] == 100.0

    def test_active_teachers_counts_only_active_teachers(self) -> None:
        UserFactory(role=Role.TEACHER, is_active=True)
        UserFactory(role=Role.TEACHER, is_active=True)
        UserFactory(role=Role.TEACHER, is_active=False)
        AdminUserFactory(is_active=True)

        result = services.summary()

        assert result["active_teachers"] == 2


DAY_START = datetime(2026, 10, 21, 3, 0, tzinfo=UTC)  # meia-noite em America/Maceio
DAY_END = DAY_START + timedelta(days=1) - timedelta(microseconds=1)


def _created_at(lesson_plan, moment) -> None:
    # `auto_now_add` ignora o valor passado na criação.
    LessonPlan.objects.filter(pk=lesson_plan.pk).update(created_at=moment)


class TestDailySummary:
    def test_counts_only_the_teachers_items_inside_the_interval(self) -> None:
        teacher = UserFactory()
        _created_at(LessonPlanFactory(teacher=teacher, status=PlanStatus.FAILED), DAY_START)
        _created_at(LessonPlanFactory(teacher=teacher), DAY_END)
        _created_at(LessonPlanFactory(teacher=teacher), DAY_START - timedelta(seconds=1))
        _created_at(LessonPlanFactory(), DAY_START + timedelta(hours=1))
        LessonFactory(
            teacher=teacher,
            starts_at=DAY_START + timedelta(hours=10),
            ends_at=DAY_START + timedelta(hours=11),
        )
        LessonFactory(
            teacher=teacher,
            starts_at=DAY_START + timedelta(hours=12),
            ends_at=DAY_START + timedelta(hours=13),
            is_canceled=True,
        )
        LessonFactory(
            teacher=teacher,
            starts_at=DAY_END + timedelta(hours=1),
            ends_at=DAY_END + timedelta(hours=2),
        )
        ActivityFactory(teacher=teacher, starts_at=DAY_START + timedelta(hours=9))
        ActivityFactory(teacher=teacher, starts_at=DAY_START + timedelta(hours=9), is_done=True)
        ActivityFactory(starts_at=DAY_START + timedelta(hours=9))

        result = services.daily_summary(
            teacher=teacher, starts_after=DAY_START, starts_before=DAY_END
        )

        assert result == {"lesson_plans": 2, "lessons": 1, "activities": 2}

    def test_teacher_with_nothing_gets_zeros(self) -> None:
        result = services.daily_summary(
            teacher=UserFactory(), starts_after=DAY_START, starts_before=DAY_END
        )

        assert result == {"lesson_plans": 0, "lessons": 0, "activities": 0}
