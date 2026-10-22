import pytest
from rest_framework.test import APIClient

from accounts.tests.factories import UserFactory
from lesson_plans.models import PlanStatus
from lesson_plans.tasks import generate_lesson_plan_task
from lesson_plans.viewsets import LessonPlanGenerationThrottle

from .factories import LessonPlanFactory

pytestmark = pytest.mark.django_db


def authenticated_client(user) -> APIClient:
    client = APIClient()
    client.force_authenticate(user=user)
    return client


@pytest.fixture(autouse=True)
def _no_op_task_delay(monkeypatch):
    """Nenhum teste de view deve depender do broker Celery de verdade."""
    monkeypatch.setattr(generate_lesson_plan_task, "delay", lambda lesson_plan_id: None)


class TestLessonPlanViewSetAuthentication:
    def test_anonymous_gets_401(self) -> None:
        response = APIClient().get("/api/v1/lesson-plans/")

        assert response.status_code == 401
        assert response.data["error"]["code"] == "UNAUTHENTICATED"


class TestLessonPlanListAndRetrieveIsolation:
    def test_teacher_only_lists_own_plans(self) -> None:
        teacher = UserFactory()
        other_teacher = UserFactory()
        LessonPlanFactory.create_batch(2, teacher=teacher)
        LessonPlanFactory.create_batch(3, teacher=other_teacher)
        client = authenticated_client(teacher)

        response = client.get("/api/v1/lesson-plans/")

        assert response.status_code == 200
        assert response.data["count"] == 2

    def test_retrieving_another_teachers_plan_returns_404_not_403(self) -> None:
        owner = UserFactory()
        intruder = UserFactory()
        lesson_plan = LessonPlanFactory(teacher=owner)
        client = authenticated_client(intruder)

        response = client.get(f"/api/v1/lesson-plans/{lesson_plan.id}/")

        assert response.status_code == 404
        assert response.data["error"]["code"] == "NOT_FOUND"

    def test_owner_retrieves_own_plan(self) -> None:
        teacher = UserFactory()
        lesson_plan = LessonPlanFactory(teacher=teacher)
        client = authenticated_client(teacher)

        response = client.get(f"/api/v1/lesson-plans/{lesson_plan.id}/")

        assert response.status_code == 200
        assert response.data["id"] == str(lesson_plan.id)


class TestLessonPlanCreate:
    def test_create_returns_202_and_pending_status(self) -> None:
        teacher = UserFactory()
        client = authenticated_client(teacher)

        response = client.post(
            "/api/v1/lesson-plans/",
            {
                "title": "Frações equivalentes",
                "subject": "Matemática",
                "grade": "7º ano",
                "topic": "Frações",
                "duration_minutes": 50,
            },
        )

        assert response.status_code == 202
        assert response.data["status"] == PlanStatus.PENDING

    def test_create_without_duration_and_notes_uses_the_defaults(self) -> None:
        response = authenticated_client(UserFactory()).post(
            "/api/v1/lesson-plans/",
            {"title": "Frações", "subject": "Matemática", "grade": "7º ano", "topic": "Frações"},
        )

        assert response.status_code == 202
        assert response.data["duration_minutes"] == 50
        assert response.data["notes"] == ""

    def test_create_with_missing_fields_returns_validation_contract(self) -> None:
        teacher = UserFactory()
        client = authenticated_client(teacher)

        response = client.post("/api/v1/lesson-plans/", {"title": "Sem os outros campos"})

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"
        assert "subject" in response.data["error"]["details"]

    def test_create_is_throttled_after_daily_limit(self, monkeypatch) -> None:
        # `THROTTLE_RATES` é lido uma vez na classe do DRF — mutar o dict
        # compartilhado é o jeito confiável de baixar o limite só para este teste
        # (`override_settings` não é suficiente: não invalida esse cache de classe).
        monkeypatch.setitem(
            LessonPlanGenerationThrottle.THROTTLE_RATES, "lesson_plan_generation", "2/day"
        )
        teacher = UserFactory()
        client = authenticated_client(teacher)
        payload = {
            "title": "Frações",
            "subject": "Matemática",
            "grade": "7º ano",
            "topic": "Frações",
        }

        client.post("/api/v1/lesson-plans/", payload)
        client.post("/api/v1/lesson-plans/", payload)
        response = client.post("/api/v1/lesson-plans/", payload)

        assert response.status_code == 429
        assert response.data["error"]["code"] == "RATE_LIMITED"

    def test_listing_is_not_throttled_by_generation_scope(self) -> None:
        teacher = UserFactory()
        client = authenticated_client(teacher)

        for _ in range(3):
            response = client.get("/api/v1/lesson-plans/")
            assert response.status_code == 200


class TestLessonPlanDestroy:
    def test_owner_deletes_own_plan(self) -> None:
        teacher = UserFactory()
        lesson_plan = LessonPlanFactory(teacher=teacher)
        client = authenticated_client(teacher)

        response = client.delete(f"/api/v1/lesson-plans/{lesson_plan.id}/")

        assert response.status_code == 204

    def test_deleting_another_teachers_plan_returns_404(self) -> None:
        owner = UserFactory()
        intruder = UserFactory()
        lesson_plan = LessonPlanFactory(teacher=owner)
        client = authenticated_client(intruder)

        response = client.delete(f"/api/v1/lesson-plans/{lesson_plan.id}/")

        assert response.status_code == 404


class TestLessonPlanRetryAction:
    def test_retry_reenqueues_failed_plan(self) -> None:
        teacher = UserFactory()
        lesson_plan = LessonPlanFactory(
            teacher=teacher, status=PlanStatus.FAILED, error_message="erro anterior"
        )
        client = authenticated_client(teacher)

        response = client.post(f"/api/v1/lesson-plans/{lesson_plan.id}/retry/")

        assert response.status_code == 200
        assert response.data["status"] == PlanStatus.PENDING
        assert response.data["error_message"] == ""

    def test_retry_on_non_failed_plan_returns_validation_error(self) -> None:
        teacher = UserFactory()
        lesson_plan = LessonPlanFactory(teacher=teacher, status=PlanStatus.COMPLETED)
        client = authenticated_client(teacher)

        response = client.post(f"/api/v1/lesson-plans/{lesson_plan.id}/retry/")

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"

    def test_retry_on_another_teachers_plan_returns_404(self) -> None:
        owner = UserFactory()
        intruder = UserFactory()
        lesson_plan = LessonPlanFactory(teacher=owner, status=PlanStatus.FAILED)
        client = authenticated_client(intruder)

        response = client.post(f"/api/v1/lesson-plans/{lesson_plan.id}/retry/")

        assert response.status_code == 404


class TestLessonPlanListFilters:
    def test_search_matches_part_of_the_title_ignoring_case(self) -> None:
        teacher = UserFactory()
        match = LessonPlanFactory(teacher=teacher, title="Frações equivalentes")
        LessonPlanFactory(teacher=teacher, title="Revolução Industrial")

        response = authenticated_client(teacher).get("/api/v1/lesson-plans/", {"search": "FRAÇ"})

        assert [item["id"] for item in response.data["results"]] == [str(match.id)]

    def test_subject_matches_exactly_ignoring_case(self) -> None:
        teacher = UserFactory()
        match = LessonPlanFactory(teacher=teacher, subject="Matemática")
        LessonPlanFactory(teacher=teacher, subject="Matemática Financeira")

        response = authenticated_client(teacher).get(
            "/api/v1/lesson-plans/", {"subject": "matemática"}
        )

        assert [item["id"] for item in response.data["results"]] == [str(match.id)]

    def test_filters_never_reach_another_teachers_plans(self) -> None:
        teacher = UserFactory()
        LessonPlanFactory(title="Frações", subject="Matemática")

        response = authenticated_client(teacher).get(
            "/api/v1/lesson-plans/", {"search": "Frações", "subject": "Matemática"}
        )

        assert response.data["count"] == 0

    def test_empty_filters_list_everything(self) -> None:
        teacher = UserFactory()
        LessonPlanFactory.create_batch(2, teacher=teacher)

        response = authenticated_client(teacher).get(
            "/api/v1/lesson-plans/", {"search": "", "subject": ""}
        )

        assert response.data["count"] == 2

    def test_too_long_search_is_validation_error(self) -> None:
        response = authenticated_client(UserFactory()).get(
            "/api/v1/lesson-plans/", {"search": "x" * 201}
        )

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"
        assert "search" in response.data["error"]["details"]


class TestLessonPlanContent:
    def test_completed_plan_returns_content_as_stored(self) -> None:
        teacher = UserFactory()
        content = {
            "objectives": ["Comparar frações"],
            "steps": [{"title": "Introdução", "duration_minutes": 10, "description": "..."}],
            "resources": ["Quadro"],
            "assessment": "Exercícios",
        }
        lesson_plan = LessonPlanFactory(
            teacher=teacher, status=PlanStatus.COMPLETED, content=content
        )

        response = authenticated_client(teacher).get(f"/api/v1/lesson-plans/{lesson_plan.id}/")

        assert response.data["content"] == content

    def test_pending_plan_has_null_content(self) -> None:
        teacher = UserFactory()
        lesson_plan = LessonPlanFactory(teacher=teacher)

        response = authenticated_client(teacher).get(f"/api/v1/lesson-plans/{lesson_plan.id}/")

        assert response.data["content"] is None
