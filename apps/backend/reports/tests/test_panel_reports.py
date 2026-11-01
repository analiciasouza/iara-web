import io
from datetime import date, datetime, timedelta

import pytest
from django.utils import timezone
from openpyxl import load_workbook
from rest_framework.test import APIClient

from accounts.models import Role
from accounts.tests.factories import (
    AdminUserFactory,
    InstitutionFactory,
    MembershipFactory,
    UserFactory,
)
from lesson_plans.models import FeedbackRating, LessonPlan, LessonPlanFeedback, PlanStatus
from lesson_plans.tests.factories import LessonPlanFactory
from reports import exports, services

pytestmark = pytest.mark.django_db


def at(day: date, hour: int = 12) -> datetime:
    """Horário no fuso do servidor, que é o das datas do filtro."""
    return timezone.make_aware(datetime(day.year, day.month, day.day, hour))


def plan(*, created_at: datetime, generated_after: float | None = None, **fields):
    """`created_at` é `auto_now_add`: só um `update` depois de criado consegue fixá-lo."""
    lesson_plan = LessonPlanFactory(**fields)
    changes = {"created_at": created_at}
    if generated_after is not None:
        changes["generated_at"] = created_at + timedelta(seconds=generated_after)
    LessonPlan.objects.filter(id=lesson_plan.id).update(**changes)
    lesson_plan.refresh_from_db()
    return lesson_plan


def admin_client() -> APIClient:
    client = APIClient()
    client.force_authenticate(user=AdminUserFactory())
    return client


MARCH_1 = date(2026, 3, 1)
MARCH_31 = date(2026, 3, 31)


class TestLessonPlanReport:
    def test_counts_by_status_rate_and_average_time(self) -> None:
        plan(created_at=at(MARCH_1), status=PlanStatus.COMPLETED, generated_after=10)
        plan(created_at=at(MARCH_1), status=PlanStatus.COMPLETED, generated_after=20)
        plan(created_at=at(MARCH_1), status=PlanStatus.FAILED)
        plan(created_at=at(MARCH_1), status=PlanStatus.PENDING)
        plan(created_at=at(MARCH_1), status=PlanStatus.PROCESSING)

        report = services.lesson_plan_report()

        assert report["total"] == 5
        assert report["completed"] == 2
        assert report["failed"] == 1
        assert report["in_progress"] == 2
        assert report["success_rate"] == 40.0
        assert report["average_generation_seconds"] == 15.0

    def test_empty_report_has_zero_rate_and_no_average(self) -> None:
        report = services.lesson_plan_report()

        assert report == {
            "total": 0,
            "completed": 0,
            "failed": 0,
            "in_progress": 0,
            "success_rate": 0.0,
            "average_generation_seconds": None,
            "by_subject": [],
            "by_grade": [],
            "feedback_total": 0,
            "feedback_positive": 0,
            "feedback_negative": 0,
            "approval_rate": 0.0,
            "approval_by_version": [],
        }

    def test_approval_is_split_by_prompt_version_and_model(self) -> None:
        for prompt_version, model_used, rating in [
            ("v1", "qwen-plus", FeedbackRating.NEGATIVE),
            ("v2", "qwen-plus", FeedbackRating.POSITIVE),
            ("v2", "qwen-plus", FeedbackRating.POSITIVE),
            ("v2", "qwen-plus", FeedbackRating.NEGATIVE),
            ("v2", "gpt-4o-mini", FeedbackRating.POSITIVE),
        ]:
            rated = plan(
                created_at=at(MARCH_1),
                status=PlanStatus.COMPLETED,
                prompt_version=prompt_version,
                model_used=model_used,
            )
            LessonPlanFeedback.objects.create(lesson_plan=rated, rating=rating)
        plan(created_at=at(MARCH_1), status=PlanStatus.COMPLETED, prompt_version="v2")

        report = services.lesson_plan_report()

        assert report["feedback_total"] == 5
        assert report["feedback_positive"] == 3
        assert report["feedback_negative"] == 2
        assert report["approval_rate"] == 60.0
        assert report["approval_by_version"] == [
            {
                "prompt_version": "v2",
                "model_used": "qwen-plus",
                "total": 3,
                "positive": 2,
                "negative": 1,
                "approval_rate": 66.7,
            },
            {
                "prompt_version": "v2",
                "model_used": "gpt-4o-mini",
                "total": 1,
                "positive": 1,
                "negative": 0,
                "approval_rate": 100.0,
            },
            {
                "prompt_version": "v1",
                "model_used": "qwen-plus",
                "total": 1,
                "positive": 0,
                "negative": 1,
                "approval_rate": 0.0,
            },
        ]

    def test_breakdown_by_subject_and_grade_ordered_by_total(self) -> None:
        for subject, grade, status in [
            ("História", "9º ano", PlanStatus.COMPLETED),
            ("Matemática", "7º ano", PlanStatus.COMPLETED),
            ("Matemática", "7º ano", PlanStatus.FAILED),
        ]:
            plan(created_at=at(MARCH_1), subject=subject, grade=grade, status=status)

        report = services.lesson_plan_report()

        assert report["by_subject"] == [
            {"name": "Matemática", "total": 2, "completed": 1},
            {"name": "História", "total": 1, "completed": 1},
        ]
        assert report["by_grade"] == [
            {"name": "7º ano", "total": 2, "completed": 1},
            {"name": "9º ano", "total": 1, "completed": 1},
        ]

    def test_period_includes_both_end_days(self) -> None:
        plan(created_at=at(MARCH_1 - timedelta(days=1), hour=23))
        plan(created_at=at(MARCH_1, hour=0))
        plan(created_at=at(MARCH_31, hour=23))
        plan(created_at=at(MARCH_31 + timedelta(days=1), hour=0))

        report = services.lesson_plan_report(start_date=MARCH_1, end_date=MARCH_31)

        assert report["total"] == 2

    def test_open_ended_periods(self) -> None:
        plan(created_at=at(MARCH_1 - timedelta(days=10)))
        plan(created_at=at(MARCH_31 + timedelta(days=10)))

        assert services.lesson_plan_report(start_date=MARCH_1)["total"] == 1
        assert services.lesson_plan_report(end_date=MARCH_31)["total"] == 1

    def test_institution_filter_counts_teachers_linked_to_it(self) -> None:
        school = InstitutionFactory()
        other_school = InstitutionFactory()
        linked = MembershipFactory(institution=school).user
        # Vínculo nas duas: conta nas duas, sem duplicar.
        MembershipFactory(user=linked, institution=other_school)
        plan(created_at=at(MARCH_1), teacher=linked)
        plan(created_at=at(MARCH_1), teacher=UserFactory())

        assert services.lesson_plan_report(institution=school)["total"] == 1
        assert services.lesson_plan_report(institution=other_school)["total"] == 1
        assert services.lesson_plan_report()["total"] == 2


class TestTeacherUsage:
    def test_counts_period_plans_and_keeps_teachers_without_plans(self) -> None:
        busy = UserFactory(name="Bia")
        idle = UserFactory(name="Caio")
        AdminUserFactory()
        plan(created_at=at(MARCH_1), teacher=busy, status=PlanStatus.COMPLETED)
        plan(created_at=at(MARCH_1), teacher=busy, status=PlanStatus.FAILED)
        latest = plan(created_at=at(MARCH_31 + timedelta(days=5)), teacher=busy)

        teachers = list(services.teacher_usage(start_date=MARCH_1, end_date=MARCH_31))

        assert [teacher.name for teacher in teachers] == ["Bia", "Caio"]
        assert teachers[0].lesson_plans_count == 2
        assert teachers[0].completed_lesson_plans_count == 1
        # O último plano é de todos os tempos, não só do período.
        assert teachers[0].last_lesson_plan_at == latest.created_at
        assert teachers[1].id == idle.id
        assert teachers[1].lesson_plans_count == 0
        assert teachers[1].last_lesson_plan_at is None

    def test_institution_filter_and_institution_names(self) -> None:
        school = InstitutionFactory(name="Escola B")
        teacher = MembershipFactory(institution=school).user
        MembershipFactory(user=teacher, institution=InstitutionFactory(name="Escola A"))
        UserFactory()

        teachers = list(services.teacher_usage(institution=school))

        assert [found.id for found in teachers] == [teacher.id]
        assert services.institution_names(teachers[0]) == ["Escola A", "Escola B"]


def csv_lines(table) -> list[str]:
    return exports.to_csv(table).decode("utf-8").splitlines()


def xlsx_rows(table) -> tuple:
    sheet = load_workbook(io.BytesIO(exports.to_xlsx(table))).active
    return sheet, list(sheet.iter_rows(values_only=True))


class TestCsvExports:
    def test_lesson_plans_csv_has_bom_header_and_one_row_per_plan(self) -> None:
        teacher = UserFactory(name="Bia", email="bia@escola.com")
        plan(
            created_at=at(MARCH_1, hour=9),
            teacher=teacher,
            subject="História",
            grade="9º ano",
            topic="Revolução",
            status=PlanStatus.COMPLETED,
            model_used="qwen-plus",
            generated_after=8.3,
        )
        plan(created_at=at(MARCH_1, hour=10), teacher=teacher, status=PlanStatus.FAILED)

        lines = csv_lines(services.lesson_plans_table())

        assert lines[0] == (
            "\ufeffData;Professor;E-mail;Disciplina;Série;Tema;Status;Modelo de IA;"
            "Tempo de geração (s);Avaliação;Comentário da avaliação"
        )
        assert lines[1] == (
            "01/03/2026 09:00;Bia;bia@escola.com;História;9º ano;Revolução;Concluído;"
            "qwen-plus;8,3;;"
        )
        assert lines[2].endswith(";Erro;;;;")
        assert len(lines) == 3

    def test_lesson_plans_csv_has_rating_and_neutralized_comment(self) -> None:
        rated = plan(created_at=at(MARCH_1), status=PlanStatus.COMPLETED)
        LessonPlanFeedback.objects.create(
            lesson_plan=rated, rating=FeedbackRating.NEGATIVE, comment="=muito curto"
        )

        assert csv_lines(services.lesson_plans_table())[1].endswith(";Ruim;'=muito curto")

    def test_teacher_usage_csv(self) -> None:
        teacher = MembershipFactory(
            user=UserFactory(name="Bia", email="bia@escola.com", is_active=False),
            institution=InstitutionFactory(name="Escola A"),
        ).user
        plan(created_at=at(MARCH_1, hour=9), teacher=teacher, status=PlanStatus.COMPLETED)

        lines = csv_lines(services.teacher_usage_table())

        assert lines[0] == (
            "\ufeffProfessor;E-mail;Status;Instituições;Planos no período;"
            "Planos concluídos;Último plano"
        )
        assert lines[1] == "Bia;bia@escola.com;Inativo;Escola A;1;1;01/03/2026 09:00"

    @pytest.mark.parametrize("topic", ["=1+1", "+55", "-2", "@SOMA(A1)"])
    def test_csv_neutralizes_text_that_would_become_a_formula(self, topic: str) -> None:
        plan(created_at=at(MARCH_1), topic=topic)

        assert f";'{topic};" in csv_lines(services.lesson_plans_table())[1]


class TestXlsxExports:
    def test_lesson_plans_xlsx_keeps_dates_and_numbers_as_values(self) -> None:
        plan(
            created_at=at(MARCH_1, hour=9),
            teacher=UserFactory(name="Bia"),
            status=PlanStatus.COMPLETED,
            generated_after=8.3,
        )
        plan(created_at=at(MARCH_1, hour=10), status=PlanStatus.FAILED)

        sheet, rows = xlsx_rows(services.lesson_plans_table())

        assert sheet.title == "Planos de aula"
        assert rows[0][0] == "Data"
        assert sheet["A1"].font.bold
        assert rows[1][0] == datetime(2026, 3, 1, 9, 0)
        assert sheet["A2"].number_format == "dd/mm/yyyy hh:mm"
        assert rows[1][1] == "Bia"
        assert rows[1][8] == 8.3
        assert sheet["I2"].number_format == "0.0"
        assert rows[2][8] is None
        assert len(rows) == 3
        assert sheet.freeze_panes == "A2"
        assert sheet.auto_filter.ref == "A1:K3"

    def test_teacher_usage_xlsx_counts_are_numbers(self) -> None:
        teacher = UserFactory(name="Bia")
        plan(created_at=at(MARCH_1, hour=9), teacher=teacher, status=PlanStatus.COMPLETED)
        UserFactory(name="Caio")

        sheet, rows = xlsx_rows(services.teacher_usage_table())

        assert sheet.title == "Uso por professor"
        assert rows[1][4:] == (1, 1, datetime(2026, 3, 1, 9, 0))
        assert rows[2][4:] == (0, 0, None)

    def test_xlsx_writes_formula_like_text_as_text(self) -> None:
        plan(created_at=at(MARCH_1), topic='=HYPERLINK("http://x")')

        sheet, rows = xlsx_rows(services.lesson_plans_table())

        assert rows[1][5] == '=HYPERLINK("http://x")'
        assert sheet["F2"].data_type == "s"

    def test_long_text_caps_the_column_width(self) -> None:
        plan(created_at=at(MARCH_1), topic="x" * 300)

        sheet, _ = xlsx_rows(services.lesson_plans_table())

        assert sheet.column_dimensions["F"].width == 50


REPORT_URLS = [
    "/api/v1/reports/lesson-plans/",
    "/api/v1/reports/lesson-plans/export/",
    "/api/v1/reports/teachers/",
    "/api/v1/reports/teachers/export/",
]


class TestReportViews:
    @pytest.mark.parametrize("url", REPORT_URLS)
    def test_only_admin(self, url: str) -> None:
        teacher_client = APIClient()
        teacher_client.force_authenticate(user=UserFactory(role=Role.TEACHER))

        assert APIClient().get(url).status_code == 401
        assert teacher_client.get(url).status_code == 403

    @pytest.mark.parametrize("url", REPORT_URLS)
    def test_end_before_start_returns_validation_contract(self, url: str) -> None:
        response = admin_client().get(url, {"start_date": "2026-03-31", "end_date": "2026-03-01"})

        assert response.status_code == 400
        assert response.json()["error"]["details"]["end_date"] == [
            "A data final deve ser igual ou posterior à inicial."
        ]

    def test_unknown_institution_returns_validation(self) -> None:
        response = admin_client().get(
            "/api/v1/reports/lesson-plans/",
            {"institution": "00000000-0000-0000-0000-000000000000"},
        )

        assert response.status_code == 400
        assert "institution" in response.data["error"]["details"]

    def test_lesson_plan_report_applies_filters(self) -> None:
        school = InstitutionFactory()
        teacher = MembershipFactory(institution=school).user
        plan(created_at=at(MARCH_1), teacher=teacher, status=PlanStatus.COMPLETED)
        plan(created_at=at(MARCH_31 + timedelta(days=1)), teacher=teacher)

        response = admin_client().get(
            "/api/v1/reports/lesson-plans/",
            {"start_date": "2026-03-01", "end_date": "2026-03-31", "institution": school.id},
        )

        assert response.status_code == 200
        assert response.data["total"] == 1
        assert response.data["success_rate"] == 100.0

    def test_teacher_report_is_paginated(self) -> None:
        UserFactory.create_batch(3)

        response = admin_client().get("/api/v1/reports/teachers/", {"page_size": 2})

        assert response.status_code == 200
        assert response.data["count"] == 3
        assert len(response.data["results"]) == 2
        assert set(response.data["results"][0]) == {
            "id",
            "name",
            "email",
            "is_active",
            "institutions",
            "lesson_plans",
            "completed_lesson_plans",
            "last_lesson_plan_at",
        }

    def test_teacher_report_row(self) -> None:
        teacher = MembershipFactory(
            user=UserFactory(name="Bia"), institution=InstitutionFactory(name="Escola A")
        ).user
        plan(created_at=at(MARCH_1), teacher=teacher, status=PlanStatus.COMPLETED)

        response = admin_client().get("/api/v1/reports/teachers/")

        row = response.data["results"][0]
        assert row["name"] == "Bia"
        assert row["institutions"] == ["Escola A"]
        assert row["lesson_plans"] == 1
        assert row["completed_lesson_plans"] == 1
        assert row["last_lesson_plan_at"] is not None

    @pytest.mark.parametrize(
        ("url", "name"),
        [
            ("/api/v1/reports/lesson-plans/export/", "relatorio-planos"),
            ("/api/v1/reports/teachers/export/", "relatorio-professores"),
        ],
    )
    def test_exports_csv_by_default_with_dated_filename(self, url: str, name: str) -> None:
        response = admin_client().get(url, HTTP_ACCEPT="text/csv, application/json")

        assert response.status_code == 200
        assert response["Content-Type"] == "text/csv; charset=utf-8"
        assert response["Content-Disposition"] == (
            f'attachment; filename="{name}-{timezone.localdate():%Y-%m-%d}.csv"'
        )
        assert response.content.decode().startswith("\ufeff")

    @pytest.mark.parametrize(
        ("url", "name", "title"),
        [
            ("/api/v1/reports/lesson-plans/export/", "relatorio-planos", "Planos de aula"),
            ("/api/v1/reports/teachers/export/", "relatorio-professores", "Uso por professor"),
        ],
    )
    def test_exports_xlsx_on_request(self, url: str, name: str, title: str) -> None:
        response = admin_client().get(
            url,
            {"file_type": "xlsx"},
            HTTP_ACCEPT=f"{exports.CONTENT_TYPES['xlsx']}, application/json",
        )

        assert response.status_code == 200
        assert response["Content-Type"] == exports.CONTENT_TYPES["xlsx"]
        assert response["Content-Disposition"] == (
            f'attachment; filename="{name}-{timezone.localdate():%Y-%m-%d}.xlsx"'
        )
        assert load_workbook(io.BytesIO(response.content)).active.title == title

    def test_unknown_file_type_returns_validation(self) -> None:
        response = admin_client().get("/api/v1/reports/teachers/export/", {"file_type": "pdf"})

        assert response.status_code == 400
        assert "file_type" in response.json()["error"]["details"]
