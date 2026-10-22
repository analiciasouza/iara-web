from datetime import UTC, datetime

import pytest
from rest_framework.test import APIClient

from accounts.models import Role
from accounts.tests.factories import AdminUserFactory, UserFactory
from lesson_plans.models import PlanStatus
from lesson_plans.tests.factories import LessonPlanFactory
from schedule.tests.factories import ActivityFactory

pytestmark = pytest.mark.django_db


def authenticated_client(user) -> APIClient:
    client = APIClient()
    client.force_authenticate(user=user)
    return client


class TestSummaryView:
    def test_anonymous_gets_401(self) -> None:
        client = APIClient()

        response = client.get("/api/v1/reports/summary/")

        assert response.status_code == 401
        assert response.data["error"]["code"] == "UNAUTHENTICATED"

    def test_teacher_gets_403_not_404(self) -> None:
        teacher = UserFactory(role=Role.TEACHER)
        auth_client = authenticated_client(teacher)

        response = auth_client.get("/api/v1/reports/summary/")

        assert response.status_code == 403
        assert response.data["error"]["code"] == "FORBIDDEN"

    def test_admin_gets_the_three_numbers(self) -> None:
        admin = AdminUserFactory()
        teacher = UserFactory(role=Role.TEACHER, is_active=True)
        LessonPlanFactory(teacher=teacher, status=PlanStatus.COMPLETED)
        LessonPlanFactory(teacher=teacher, status=PlanStatus.FAILED)
        auth_client = authenticated_client(admin)

        response = auth_client.get("/api/v1/reports/summary/")

        assert response.status_code == 200
        assert response.data == {
            "active_teachers": 1,
            "lesson_plans_generated": 2,
            "success_rate": 50.0,
        }


DAILY_SUMMARY_URL = "/api/v1/reports/daily-summary/"
DAY = {"starts_after": "2026-10-21T03:00:00Z", "starts_before": "2026-10-22T02:59:59Z"}


class TestDailySummaryView:
    def test_anonymous_gets_401(self) -> None:
        response = APIClient().get(DAILY_SUMMARY_URL, DAY)

        assert response.status_code == 401
        assert response.data["error"]["code"] == "UNAUTHENTICATED"

    def test_teacher_gets_own_counts(self) -> None:
        teacher = UserFactory(role=Role.TEACHER)
        ActivityFactory(teacher=teacher, starts_at=datetime(2026, 10, 21, 12, 0, tzinfo=UTC))
        ActivityFactory(starts_at=datetime(2026, 10, 21, 12, 0, tzinfo=UTC))

        response = authenticated_client(teacher).get(DAILY_SUMMARY_URL, DAY)

        assert response.status_code == 200
        assert response.data == {"lesson_plans": 0, "lessons": 0, "activities": 1}

    def test_missing_interval_is_validation_error(self) -> None:
        response = authenticated_client(UserFactory()).get(DAILY_SUMMARY_URL)

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"
        assert set(response.data["error"]["details"]) == {"starts_after", "starts_before"}

    def test_end_before_start_is_validation_error(self) -> None:
        response = authenticated_client(UserFactory()).get(
            DAILY_SUMMARY_URL,
            {"starts_after": DAY["starts_before"], "starts_before": DAY["starts_after"]},
        )

        assert response.status_code == 400
        assert response.data["error"]["details"] == {
            "starts_before": ["Deve ser depois de starts_after."]
        }
