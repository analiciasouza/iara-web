from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.tests.factories import UserFactory
from lesson_plans.tests.factories import LessonPlanFactory

from .factories import ActivityFactory, LessonFactory

pytestmark = pytest.mark.django_db


def authenticated_client(user) -> APIClient:
    client = APIClient()
    client.force_authenticate(user=user)
    return client


def _iso(dt) -> str:
    return dt.isoformat()


class TestScheduleAuthentication:
    def test_anonymous_gets_401_on_lessons(self) -> None:
        response = APIClient().get("/api/v1/schedule/lessons/?starts_after=x&starts_before=y")

        assert response.status_code == 401
        assert response.data["error"]["code"] == "UNAUTHENTICATED"

    def test_anonymous_gets_401_on_activities(self) -> None:
        response = APIClient().get("/api/v1/schedule/activities/")

        assert response.status_code == 401
        assert response.data["error"]["code"] == "UNAUTHENTICATED"


class TestLessonViewSetIsolation:
    def test_retrieving_another_teachers_lesson_returns_404(self) -> None:
        owner = UserFactory()
        intruder = UserFactory()
        lesson = LessonFactory(teacher=owner)
        client = authenticated_client(intruder)

        response = client.get(f"/api/v1/schedule/lessons/{lesson.id}/")

        assert response.status_code == 404
        assert response.data["error"]["code"] == "NOT_FOUND"

    def test_updating_another_teachers_lesson_returns_404(self) -> None:
        owner = UserFactory()
        intruder = UserFactory()
        lesson = LessonFactory(teacher=owner)
        client = authenticated_client(intruder)

        response = client.patch(f"/api/v1/schedule/lessons/{lesson.id}/", {"title": "Hack"})

        assert response.status_code == 404
        assert response.data["error"]["code"] == "NOT_FOUND"

    def test_deleting_another_teachers_lesson_returns_404(self) -> None:
        owner = UserFactory()
        intruder = UserFactory()
        lesson = LessonFactory(teacher=owner)
        client = authenticated_client(intruder)

        response = client.delete(f"/api/v1/schedule/lessons/{lesson.id}/")

        assert response.status_code == 404
        assert response.data["error"]["code"] == "NOT_FOUND"

    def test_owner_retrieves_own_lesson(self) -> None:
        teacher = UserFactory()
        lesson = LessonFactory(teacher=teacher)
        client = authenticated_client(teacher)

        response = client.get(f"/api/v1/schedule/lessons/{lesson.id}/")

        assert response.status_code == 200
        assert response.data["id"] == str(lesson.id)


class TestLessonCreate:
    def test_create_lesson(self) -> None:
        teacher = UserFactory()
        client = authenticated_client(teacher)
        starts_at = timezone.now() + timedelta(days=1)
        ends_at = starts_at + timedelta(hours=1)

        response = client.post(
            "/api/v1/schedule/lessons/",
            {
                "title": "Frações",
                "subject": "Matemática",
                "starts_at": _iso(starts_at),
                "ends_at": _iso(ends_at),
                "location": "Sala 3",
            },
        )

        assert response.status_code == 201
        assert response.data["title"] == "Frações"
        assert response.data["lesson_plan"] is None

    def test_create_without_title_uses_subject_and_returns_id(self) -> None:
        starts_at = timezone.now() + timedelta(days=1)

        response = authenticated_client(UserFactory()).post(
            "/api/v1/schedule/lessons/",
            {
                "subject": "Matemática",
                "starts_at": _iso(starts_at),
                "ends_at": _iso(starts_at + timedelta(hours=1)),
                "location": "Sala 14",
                "class_group": "3º Médio B",
            },
        )

        assert response.status_code == 201
        assert response.data["id"]
        assert response.data["title"] == "Matemática"
        assert response.data["location"] == "Sala 14"
        assert response.data["class_group"] == "3º Médio B"

    def test_create_without_title_and_subject_returns_validation_error(self) -> None:
        starts_at = timezone.now() + timedelta(days=1)

        response = authenticated_client(UserFactory()).post(
            "/api/v1/schedule/lessons/",
            {"starts_at": _iso(starts_at), "ends_at": _iso(starts_at + timedelta(hours=1))},
        )

        assert response.status_code == 400
        assert response.data["error"]["details"] == {
            "title": ["Informe o título ou a disciplina."]
        }

    def test_create_links_own_lesson_plan(self) -> None:
        teacher = UserFactory()
        lesson_plan = LessonPlanFactory(teacher=teacher)
        client = authenticated_client(teacher)
        starts_at = timezone.now() + timedelta(days=1)

        response = client.post(
            "/api/v1/schedule/lessons/",
            {
                "lesson_plan_id": str(lesson_plan.id),
                "title": "Frações",
                "starts_at": _iso(starts_at),
                "ends_at": _iso(starts_at + timedelta(hours=1)),
            },
        )

        assert response.status_code == 201
        assert response.data["lesson_plan"] == lesson_plan.id

    def test_create_rejects_another_teachers_lesson_plan(self) -> None:
        teacher = UserFactory()
        other_teacher = UserFactory()
        lesson_plan = LessonPlanFactory(teacher=other_teacher)
        client = authenticated_client(teacher)
        starts_at = timezone.now() + timedelta(days=1)

        response = client.post(
            "/api/v1/schedule/lessons/",
            {
                "lesson_plan_id": str(lesson_plan.id),
                "title": "Frações",
                "starts_at": _iso(starts_at),
                "ends_at": _iso(starts_at + timedelta(hours=1)),
            },
        )

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"
        assert "lesson_plan_id" in response.data["error"]["details"]

    def test_create_with_ends_at_before_starts_at_returns_validation_error(self) -> None:
        teacher = UserFactory()
        client = authenticated_client(teacher)
        starts_at = timezone.now() + timedelta(days=1)

        response = client.post(
            "/api/v1/schedule/lessons/",
            {
                "title": "Frações",
                "starts_at": _iso(starts_at),
                "ends_at": _iso(starts_at - timedelta(hours=1)),
            },
        )

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"


class TestLessonList:
    def test_missing_starts_after_returns_400(self) -> None:
        teacher = UserFactory()
        client = authenticated_client(teacher)

        response = client.get(
            "/api/v1/schedule/lessons/", {"starts_before": _iso(timezone.now())}
        )

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"

    def test_missing_starts_before_returns_400(self) -> None:
        teacher = UserFactory()
        client = authenticated_client(teacher)

        response = client.get(
            "/api/v1/schedule/lessons/", {"starts_after": _iso(timezone.now())}
        )

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"

    def test_filters_by_period(self) -> None:
        teacher = UserFactory()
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
        client = authenticated_client(teacher)

        response = client.get(
            "/api/v1/schedule/lessons/",
            {
                "starts_after": _iso(now),
                "starts_before": _iso(now + timedelta(days=3)),
            },
        )

        assert response.status_code == 200
        assert response.data["count"] == 1
        assert response.data["results"][0]["id"] == str(inside.id)

    def test_both_period_limits_are_inclusive(self) -> None:
        teacher = UserFactory()
        day_start = timezone.now().replace(microsecond=0) + timedelta(days=1)
        day_end = day_start + timedelta(hours=23, minutes=59, seconds=59)
        at_start = LessonFactory(
            teacher=teacher, starts_at=day_start, ends_at=day_start + timedelta(hours=1)
        )
        at_end = LessonFactory(
            teacher=teacher, starts_at=day_end, ends_at=day_end + timedelta(hours=1)
        )

        response = authenticated_client(teacher).get(
            "/api/v1/schedule/lessons/",
            {"starts_after": _iso(day_start), "starts_before": _iso(day_end)},
        )

        assert {item["id"] for item in response.data["results"]} == {
            str(at_start.id),
            str(at_end.id),
        }

    def test_does_not_list_another_teachers_lessons(self) -> None:
        teacher = UserFactory()
        other_teacher = UserFactory()
        now = timezone.now()
        LessonFactory(
            teacher=other_teacher,
            starts_at=now + timedelta(days=1),
            ends_at=now + timedelta(days=1, hours=1),
        )
        client = authenticated_client(teacher)

        response = client.get(
            "/api/v1/schedule/lessons/",
            {
                "starts_after": _iso(now),
                "starts_before": _iso(now + timedelta(days=3)),
            },
        )

        assert response.status_code == 200
        assert response.data["count"] == 0


class TestLessonPatchAndDelete:
    def test_patch_cancels_lesson(self) -> None:
        teacher = UserFactory()
        lesson = LessonFactory(teacher=teacher, is_canceled=False)
        client = authenticated_client(teacher)

        response = client.patch(f"/api/v1/schedule/lessons/{lesson.id}/", {"is_canceled": True})

        assert response.status_code == 200
        assert response.data["is_canceled"] is True

    def test_patch_changes_class_group(self) -> None:
        lesson = LessonFactory()

        response = authenticated_client(lesson.teacher).patch(
            f"/api/v1/schedule/lessons/{lesson.id}/", {"class_group": "9º A"}
        )

        assert response.status_code == 200
        assert response.data["class_group"] == "9º A"

    def test_owner_deletes_own_lesson(self) -> None:
        teacher = UserFactory()
        lesson = LessonFactory(teacher=teacher)
        client = authenticated_client(teacher)

        response = client.delete(f"/api/v1/schedule/lessons/{lesson.id}/")

        assert response.status_code == 204

    def test_patch_rejects_another_teachers_lesson_plan(self) -> None:
        teacher = UserFactory()
        other_teacher = UserFactory()
        lesson_plan = LessonPlanFactory(teacher=other_teacher)
        lesson = LessonFactory(teacher=teacher)
        client = authenticated_client(teacher)

        response = client.patch(
            f"/api/v1/schedule/lessons/{lesson.id}/", {"lesson_plan_id": str(lesson_plan.id)}
        )

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"
        assert "lesson_plan_id" in response.data["error"]["details"]

    def test_patch_with_ends_at_before_existing_starts_at_returns_validation_error(self) -> None:
        teacher = UserFactory()
        starts_at = timezone.now() + timedelta(days=1)
        lesson = LessonFactory(
            teacher=teacher, starts_at=starts_at, ends_at=starts_at + timedelta(hours=1)
        )
        client = authenticated_client(teacher)

        response = client.patch(
            f"/api/v1/schedule/lessons/{lesson.id}/",
            {"ends_at": _iso(starts_at - timedelta(hours=1))},
        )

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"


class TestActivityViewSetIsolation:
    def test_retrieving_another_teachers_activity_returns_404(self) -> None:
        owner = UserFactory()
        intruder = UserFactory()
        activity = ActivityFactory(teacher=owner)
        client = authenticated_client(intruder)

        response = client.get(f"/api/v1/schedule/activities/{activity.id}/")

        assert response.status_code == 404
        assert response.data["error"]["code"] == "NOT_FOUND"

    def test_updating_another_teachers_activity_returns_404(self) -> None:
        owner = UserFactory()
        intruder = UserFactory()
        activity = ActivityFactory(teacher=owner)
        client = authenticated_client(intruder)

        response = client.patch(
            f"/api/v1/schedule/activities/{activity.id}/", {"is_done": True}
        )

        assert response.status_code == 404
        assert response.data["error"]["code"] == "NOT_FOUND"

    def test_deleting_another_teachers_activity_returns_404(self) -> None:
        owner = UserFactory()
        intruder = UserFactory()
        activity = ActivityFactory(teacher=owner)
        client = authenticated_client(intruder)

        response = client.delete(f"/api/v1/schedule/activities/{activity.id}/")

        assert response.status_code == 404
        assert response.data["error"]["code"] == "NOT_FOUND"


class TestActivityCreate:
    def test_create_activity_without_lesson(self) -> None:
        teacher = UserFactory()
        client = authenticated_client(teacher)
        starts_at = timezone.now() + timedelta(days=1)

        response = client.post(
            "/api/v1/schedule/activities/",
            {"title": "Corrigir provas", "starts_at": _iso(starts_at)},
        )

        assert response.status_code == 201
        assert response.data["title"] == "Corrigir provas"
        assert response.data["lesson"] is None

    def test_create_without_description_returns_full_activity(self) -> None:
        starts_at = timezone.now() + timedelta(days=1)

        response = authenticated_client(UserFactory()).post(
            "/api/v1/schedule/activities/",
            {"title": "Corrigir provas", "starts_at": _iso(starts_at)},
        )

        assert response.status_code == 201
        assert response.data["id"]
        assert response.data["description"] == ""
        assert response.data["reminder_enabled"] is True
        assert response.data["reminder_lead_minutes"] == 30

    def test_create_with_reminder_off(self) -> None:
        starts_at = timezone.now() + timedelta(days=1)

        response = authenticated_client(UserFactory()).post(
            "/api/v1/schedule/activities/",
            {"title": "Reunião", "starts_at": _iso(starts_at), "reminder_enabled": False},
        )

        assert response.data["reminder_enabled"] is False

    def test_create_rejects_another_teachers_lesson(self) -> None:
        teacher = UserFactory()
        other_lesson = LessonFactory()
        client = authenticated_client(teacher)
        starts_at = timezone.now() + timedelta(days=1)

        response = client.post(
            "/api/v1/schedule/activities/",
            {
                "lesson_id": str(other_lesson.id),
                "title": "Corrigir provas",
                "starts_at": _iso(starts_at),
            },
        )

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"
        assert "lesson_id" in response.data["error"]["details"]


class TestActivityUpdate:
    def test_patch_rejects_another_teachers_lesson(self) -> None:
        teacher = UserFactory()
        other_lesson = LessonFactory()
        activity = ActivityFactory(teacher=teacher)
        client = authenticated_client(teacher)

        response = client.patch(
            f"/api/v1/schedule/activities/{activity.id}/", {"lesson_id": str(other_lesson.id)}
        )

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"
        assert "lesson_id" in response.data["error"]["details"]


class TestActivityList:
    def test_list_does_not_require_date_filter(self) -> None:
        teacher = UserFactory()
        ActivityFactory.create_batch(2, teacher=teacher)
        client = authenticated_client(teacher)

        response = client.get("/api/v1/schedule/activities/")

        assert response.status_code == 200
        assert response.data["count"] == 2


class TestActivityPatchAndDelete:
    def test_patch_completes_activity(self) -> None:
        teacher = UserFactory()
        activity = ActivityFactory(teacher=teacher, is_done=False)
        client = authenticated_client(teacher)

        response = client.patch(
            f"/api/v1/schedule/activities/{activity.id}/", {"is_done": True}
        )

        assert response.status_code == 200
        assert response.data["is_done"] is True

    def test_owner_deletes_own_activity(self) -> None:
        teacher = UserFactory()
        activity = ActivityFactory(teacher=teacher)
        client = authenticated_client(teacher)

        response = client.delete(f"/api/v1/schedule/activities/{activity.id}/")

        assert response.status_code == 204


class TestActivityListFilter:
    def _ids(self, teacher, params=None) -> list[str]:
        response = authenticated_client(teacher).get("/api/v1/schedule/activities/", params or {})
        assert response.status_code == 200
        return [item["id"] for item in response.data["results"]]

    def test_has_lesson_splits_linked_and_standalone(self) -> None:
        teacher = UserFactory()
        lesson = LessonFactory(teacher=teacher)
        linked = ActivityFactory(teacher=teacher, lesson=lesson)
        standalone = ActivityFactory(teacher=teacher)

        assert self._ids(teacher, {"has_lesson": "true"}) == [str(linked.id)]
        assert self._ids(teacher, {"has_lesson": "false"}) == [str(standalone.id)]

    def test_without_filter_lists_all(self) -> None:
        teacher = UserFactory()
        ActivityFactory(teacher=teacher, lesson=LessonFactory(teacher=teacher))
        ActivityFactory(teacher=teacher)

        assert len(self._ids(teacher)) == 2

    def test_invalid_has_lesson_is_validation_error(self) -> None:
        response = authenticated_client(UserFactory()).get(
            "/api/v1/schedule/activities/", {"has_lesson": "talvez"}
        )

        assert response.status_code == 400
        assert "has_lesson" in response.data["error"]["details"]


class TestActivityRetrieveAndReminder:
    def test_owner_retrieves_activity_detail(self) -> None:
        activity = ActivityFactory()

        response = authenticated_client(activity.teacher).get(
            f"/api/v1/schedule/activities/{activity.id}/"
        )

        assert response.status_code == 200
        assert response.data["id"] == str(activity.id)

    def test_patch_turns_reminder_off(self) -> None:
        activity = ActivityFactory()

        response = authenticated_client(activity.teacher).patch(
            f"/api/v1/schedule/activities/{activity.id}/", {"reminder_enabled": False}
        )

        assert response.status_code == 200
        assert response.data["reminder_enabled"] is False

    def test_patch_changes_reminder_lead(self) -> None:
        activity = ActivityFactory()

        response = authenticated_client(activity.teacher).patch(
            f"/api/v1/schedule/activities/{activity.id}/", {"reminder_lead_minutes": 4320}
        )

        assert response.status_code == 200
        assert response.data["reminder_lead_minutes"] == 4320


class TestActivityReminderLead:
    def test_create_with_reminder_lead_of_seven_days(self) -> None:
        starts_at = timezone.now() + timedelta(days=30)

        response = authenticated_client(UserFactory()).post(
            "/api/v1/schedule/activities/",
            {
                "title": "Exame periódico",
                "starts_at": _iso(starts_at),
                "reminder_lead_minutes": 10080,
            },
        )

        assert response.status_code == 201
        assert response.data["reminder_lead_minutes"] == 10080

    def test_rejects_reminder_lead_outside_the_allowed_list(self) -> None:
        starts_at = timezone.now() + timedelta(days=1)

        response = authenticated_client(UserFactory()).post(
            "/api/v1/schedule/activities/",
            {"title": "Exame periódico", "starts_at": _iso(starts_at), "reminder_lead_minutes": 45},
        )

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"
        assert "reminder_lead_minutes" in response.data["error"]["details"]
