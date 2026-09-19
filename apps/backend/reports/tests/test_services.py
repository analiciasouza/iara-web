import pytest

from accounts.models import Role
from accounts.tests.factories import AdminUserFactory, UserFactory
from lesson_plans.models import PlanStatus
from lesson_plans.tests.factories import LessonPlanFactory
from reports import services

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
