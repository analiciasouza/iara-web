"""Fluxo de feedback do plano: aprovar, gerar de novo e detalhar (`POST .../feedback/`)."""

import importlib
from decimal import Decimal

import ia
import pytest
from django.apps import apps
from rest_framework.test import APIClient

from accounts.tests.factories import UserFactory
from lesson_plans import services
from lesson_plans.models import FeedbackAction, LessonPlanGeneration, PlanStatus
from lesson_plans.tasks import generate_lesson_plan_task
from lesson_plans.viewsets import LessonPlanGenerationThrottle

from .factories import LessonPlanFactory, LessonPlanGenerationFactory

pytestmark = pytest.mark.django_db

FIRST_CONTENT = {
    "objectives": ["Somar frações"],
    "steps": [{"title": "Aquecimento", "duration_minutes": 10, "description": "Revisão."}],
    "resources": ["Quadro"],
    "assessment": "Lista de exercícios.",
}


def _content(marker: str) -> dict:
    return {**FIRST_CONTENT, "assessment": marker}


def _fake_generated_plan(content: dict) -> ia.GeneratedPlan:
    return ia.GeneratedPlan(
        content=ia.PlanContent(**content),
        raw={"id": "chatcmpl-test"},
        model="gpt-4o-mini",
        input_tokens=100,
        output_tokens=200,
        cost=Decimal("0.001000"),
        prompt_version="v1",
    )


def _completed_plan(**kwargs):
    return LessonPlanFactory(status=PlanStatus.COMPLETED, content=FIRST_CONTENT, **kwargs)


def _feedback_url(lesson_plan) -> str:
    return f"/api/v1/lesson-plans/{lesson_plan.id}/feedback/"


def _client(user) -> APIClient:
    client = APIClient()
    client.force_authenticate(user=user)
    return client


def _user_prompt(generation: LessonPlanGeneration) -> str:
    return generation.prompt_sent[-1]["content"]


@pytest.fixture
def delay_calls(monkeypatch) -> list[str]:
    calls: list[str] = []
    monkeypatch.setattr(
        generate_lesson_plan_task, "delay", lambda lesson_plan_id: calls.append(lesson_plan_id)
    )
    return calls


@pytest.fixture
def fake_ia(monkeypatch):
    """IA de mentira: devolve o próximo conteúdo da fila e guarda os contextos recebidos."""
    state = {"contents": [], "contexts": []}

    def fake_generate(context, settings):
        state["contexts"].append(context)
        return _fake_generated_plan(state["contents"].pop(0))

    monkeypatch.setattr(ia, "generate_lesson_plan", fake_generate)
    return state


def _regenerate(lesson_plan, action, fake_ia, captured, instructions: str = "", marker: str = ""):
    """Dá o feedback e roda a geração enfileirada, como o worker faria depois do commit."""
    fake_ia["contents"].append(_content(marker or f"versão de {action}"))
    with captured(execute=True):
        services.submit_feedback(lesson_plan=lesson_plan, action=action, instructions=instructions)
    services.run_generation(str(lesson_plan.id))
    lesson_plan.refresh_from_db()
    return lesson_plan.generations.order_by("-version").first()


class TestApprove:
    def test_approves_current_version_and_does_not_enqueue(
        self, delay_calls, django_capture_on_commit_callbacks
    ) -> None:
        teacher = UserFactory()
        lesson_plan = _completed_plan(teacher=teacher)

        with django_capture_on_commit_callbacks(execute=True):
            response = _client(teacher).post(
                _feedback_url(lesson_plan), {"action": "APPROVE"}, format="json"
            )

        assert response.status_code == 200
        generation = lesson_plan.generations.get()
        assert response.data["approved_generation"] == generation.id
        assert response.data["status"] == PlanStatus.COMPLETED
        generation.refresh_from_db()
        assert generation.feedback == FeedbackAction.APPROVE
        assert generation.feedback_at is not None
        assert lesson_plan.generations.count() == 1
        assert delay_calls == []

    def test_ignores_instructions(self, delay_calls) -> None:
        teacher = UserFactory()
        lesson_plan = _completed_plan(teacher=teacher)

        response = _client(teacher).post(
            _feedback_url(lesson_plan),
            {"action": "APPROVE", "instructions": "mude tudo"},
            format="json",
        )

        assert response.status_code == 200
        assert lesson_plan.generations.get().refinement_instructions == ""


class TestReject:
    def test_creates_new_version_without_previous_plan_in_prompt(
        self, delay_calls, fake_ia, django_capture_on_commit_callbacks
    ) -> None:
        lesson_plan = _completed_plan(topic="Frações equivalentes")

        new_generation = _regenerate(
            lesson_plan, FeedbackAction.REJECT, fake_ia, django_capture_on_commit_callbacks
        )

        assert new_generation.version == 2
        assert new_generation.source_generation.version == 1
        assert new_generation.refinement_instructions == ""
        assert "Frações equivalentes" in _user_prompt(new_generation)
        assert "Plano de aula atual" not in _user_prompt(new_generation)
        assert "previous_content" not in fake_ia["contexts"][-1]
        assert delay_calls == [str(lesson_plan.id)]

    def test_returns_202_with_the_new_generation_id(self, delay_calls) -> None:
        teacher = UserFactory()
        lesson_plan = _completed_plan(teacher=teacher)

        response = _client(teacher).post(
            _feedback_url(lesson_plan),
            {"action": "REJECT", "instructions": "deve ser ignorado"},
            format="json",
        )

        assert response.status_code == 202
        new_generation = lesson_plan.generations.get(version=2)
        assert response.data["current_generation"]["id"] == str(new_generation.id)
        assert response.data["current_generation"]["status"] == PlanStatus.PENDING
        assert response.data["status"] == PlanStatus.PENDING
        assert new_generation.refinement_instructions == ""


class TestRefine:
    def test_creates_new_version_with_previous_plan_and_instructions_in_prompt(
        self, delay_calls, fake_ia, django_capture_on_commit_callbacks
    ) -> None:
        lesson_plan = _completed_plan(topic="Frações equivalentes")

        new_generation = _regenerate(
            lesson_plan,
            FeedbackAction.REFINE,
            fake_ia,
            django_capture_on_commit_callbacks,
            instructions="Detalhe o aquecimento.",
        )

        prompt = _user_prompt(new_generation)
        assert new_generation.version == 2
        assert new_generation.refinement_instructions == "Detalhe o aquecimento."
        assert "Detalhe o aquecimento." in prompt
        assert "Lista de exercícios." in prompt  # conteúdo da versão 1
        assert "Frações equivalentes" in prompt  # campos do formulário como contexto
        assert lesson_plan.status == PlanStatus.COMPLETED
        assert lesson_plan.content == new_generation.content

    def test_successive_refinements_use_the_latest_version_as_base(
        self, delay_calls, fake_ia, django_capture_on_commit_callbacks
    ) -> None:
        lesson_plan = _completed_plan()
        _regenerate(
            lesson_plan,
            FeedbackAction.REFINE,
            fake_ia,
            django_capture_on_commit_callbacks,
            instructions="Primeiro ajuste.",
            marker="conteúdo da versão 2",
        )

        third = _regenerate(
            lesson_plan,
            FeedbackAction.REFINE,
            fake_ia,
            django_capture_on_commit_callbacks,
            instructions="Segundo ajuste.",
        )

        prompt = _user_prompt(third)
        assert third.version == 3
        assert third.source_generation.version == 2
        assert "conteúdo da versão 2" in prompt
        assert "Lista de exercícios." not in prompt
        assert "Primeiro ajuste." not in prompt

    @pytest.mark.parametrize("payload", [{}, {"instructions": ""}, {"instructions": "   "}])
    def test_requires_instructions(self, delay_calls, payload) -> None:
        teacher = UserFactory()
        lesson_plan = _completed_plan(teacher=teacher)

        response = _client(teacher).post(
            _feedback_url(lesson_plan), {"action": "REFINE", **payload}, format="json"
        )

        assert response.status_code == 400
        assert response.data["error"]["code"] == "VALIDATION"
        assert "instructions" in response.data["error"]["details"]
        assert lesson_plan.generations.count() == 1
        assert delay_calls == []


class TestFeedbackRules:
    def test_rejects_feedback_on_an_old_version(self, delay_calls) -> None:
        teacher = UserFactory()
        lesson_plan = _completed_plan(teacher=teacher)
        old_generation = lesson_plan.generations.get()
        old_generation.feedback = FeedbackAction.REJECT
        old_generation.save()
        LessonPlanGenerationFactory(lesson_plan=lesson_plan, version=2)

        response = _client(teacher).post(
            _feedback_url(lesson_plan),
            {"action": "APPROVE", "generation": str(old_generation.id)},
            format="json",
        )

        assert response.status_code == 400
        assert "status" in response.data["error"]["details"]

    def test_accepts_explicit_latest_version(self, delay_calls) -> None:
        teacher = UserFactory()
        lesson_plan = _completed_plan(teacher=teacher)

        response = _client(teacher).post(
            _feedback_url(lesson_plan),
            {"action": "APPROVE", "generation": str(lesson_plan.generations.get().id)},
            format="json",
        )

        assert response.status_code == 200

    def test_rejects_version_that_already_has_feedback(self, delay_calls) -> None:
        teacher = UserFactory()
        lesson_plan = _completed_plan(teacher=teacher)
        client = _client(teacher)
        client.post(_feedback_url(lesson_plan), {"action": "APPROVE"}, format="json")

        response = client.post(_feedback_url(lesson_plan), {"action": "REJECT"}, format="json")

        assert response.status_code == 400
        assert lesson_plan.generations.count() == 1
        assert delay_calls == []

    @pytest.mark.parametrize(
        "status", [PlanStatus.PENDING, PlanStatus.PROCESSING, PlanStatus.FAILED]
    )
    def test_rejects_plan_whose_generation_has_not_completed(self, delay_calls, status) -> None:
        teacher = UserFactory()
        lesson_plan = LessonPlanFactory(teacher=teacher, status=status)

        response = _client(teacher).post(
            _feedback_url(lesson_plan), {"action": "APPROVE"}, format="json"
        )

        assert response.status_code == 400

    def test_double_click_creates_a_single_new_version(self, delay_calls) -> None:
        teacher = UserFactory()
        lesson_plan = _completed_plan(teacher=teacher)
        client = _client(teacher)

        first = client.post(_feedback_url(lesson_plan), {"action": "REJECT"}, format="json")
        second = client.post(_feedback_url(lesson_plan), {"action": "REJECT"}, format="json")

        assert first.status_code == 202
        assert second.status_code == 400
        assert lesson_plan.generations.count() == 2

    def test_another_teachers_plan_returns_404(self, delay_calls) -> None:
        lesson_plan = _completed_plan()

        response = _client(UserFactory()).post(
            _feedback_url(lesson_plan), {"action": "REJECT"}, format="json"
        )

        assert response.status_code == 404
        assert response.data["error"]["code"] == "NOT_FOUND"
        assert lesson_plan.generations.count() == 1

    def test_regeneration_limit_returns_400(self, delay_calls, settings) -> None:
        settings.LESSON_PLAN_MAX_REGENERATIONS = 1
        teacher = UserFactory()
        lesson_plan = _completed_plan(teacher=teacher)
        lesson_plan.generations.update(feedback=FeedbackAction.REJECT)
        LessonPlanGenerationFactory(lesson_plan=lesson_plan, version=2, content=FIRST_CONTENT)

        response = _client(teacher).post(
            _feedback_url(lesson_plan), {"action": "REFINE", "instructions": "x"}, format="json"
        )

        assert response.status_code == 400
        assert "máximo" in response.data["error"]["details"]["action"][0]
        assert lesson_plan.generations.count() == 2
        assert delay_calls == []

    def test_limit_does_not_block_approval(self, delay_calls, settings) -> None:
        settings.LESSON_PLAN_MAX_REGENERATIONS = 0
        teacher = UserFactory()
        lesson_plan = _completed_plan(teacher=teacher)

        response = _client(teacher).post(
            _feedback_url(lesson_plan), {"action": "APPROVE"}, format="json"
        )

        assert response.status_code == 200

    def test_regeneration_counts_in_daily_generation_throttle(
        self, delay_calls, monkeypatch
    ) -> None:
        monkeypatch.setitem(
            LessonPlanGenerationThrottle.THROTTLE_RATES, "lesson_plan_generation", "0/day"
        )
        teacher = UserFactory()
        lesson_plan = _completed_plan(teacher=teacher)
        client = _client(teacher)

        throttled = client.post(_feedback_url(lesson_plan), {"action": "REJECT"}, format="json")
        approved = client.post(_feedback_url(lesson_plan), {"action": "APPROVE"}, format="json")

        assert throttled.status_code == 429
        assert approved.status_code == 200


class TestEnqueueAfterCommit:
    def test_task_is_enqueued_only_after_commit(
        self, delay_calls, django_capture_on_commit_callbacks
    ) -> None:
        lesson_plan = _completed_plan()

        with django_capture_on_commit_callbacks(execute=False) as callbacks:
            services.submit_feedback(lesson_plan=lesson_plan, action=FeedbackAction.REJECT)
            assert delay_calls == []

        assert len(callbacks) == 1
        callbacks[0]()
        assert delay_calls == [str(lesson_plan.id)]


class TestGenerationLifecycle:
    def test_failure_keeps_previous_versions(
        self, delay_calls, monkeypatch, django_capture_on_commit_callbacks
    ) -> None:
        lesson_plan = _completed_plan()
        with django_capture_on_commit_callbacks(execute=True):
            services.submit_feedback(
                lesson_plan=lesson_plan, action=FeedbackAction.REFINE, instructions="Ajuste."
            )

        def fail(context, settings):
            raise ia.LLMPermanentError("schema inválido")

        monkeypatch.setattr(ia, "generate_lesson_plan", fail)
        services.run_generation(str(lesson_plan.id))

        lesson_plan.refresh_from_db()
        first, second = lesson_plan.generations.order_by("version")
        assert lesson_plan.status == PlanStatus.FAILED
        assert second.status == PlanStatus.FAILED
        assert first.status == PlanStatus.COMPLETED
        assert first.content == FIRST_CONTENT
        assert lesson_plan.content == FIRST_CONTENT

    def test_retry_repeats_the_failed_version(self, delay_calls) -> None:
        lesson_plan = LessonPlanFactory(status=PlanStatus.FAILED)

        services.retry_generation(lesson_plan=lesson_plan)

        generation = lesson_plan.generations.get()
        assert generation.status == PlanStatus.PENDING

    def test_stale_failure_does_not_touch_a_completed_version(self) -> None:
        lesson_plan = _completed_plan()

        services._mark_failed(lesson_plan, "worker morto")

        assert lesson_plan.generations.get().status == PlanStatus.COMPLETED

    def test_new_plan_starts_with_version_one(self, delay_calls) -> None:
        lesson_plan = services.request_generation(
            teacher=UserFactory(), title="T", subject="S", grade="G", topic="Tema"
        )

        generation = lesson_plan.generations.get()
        assert generation.version == 1
        assert generation.status == PlanStatus.PENDING


class TestBackfillMigration:
    def test_creates_version_one_from_plan_output(self) -> None:
        lesson_plan = _completed_plan(model_used="gpt-4o-mini")
        lesson_plan.generations.all().delete()
        migration = importlib.import_module(
            "lesson_plans.migrations.0003_backfill_first_generation"
        )

        migration.create_first_generation(apps, None)
        migration.create_first_generation(apps, None)  # idempotente

        generation = lesson_plan.generations.get()
        assert generation.version == 1
        assert generation.status == PlanStatus.COMPLETED
        assert generation.content == FIRST_CONTENT
        assert generation.model_used == "gpt-4o-mini"
