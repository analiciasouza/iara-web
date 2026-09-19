import pytest
from rest_framework.test import APIClient

from accounts.models import Role
from accounts.tests.factories import AdminUserFactory, UserFactory
from lesson_plans.models import PlanStatus
from lesson_plans.tests.factories import LessonPlanFactory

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
