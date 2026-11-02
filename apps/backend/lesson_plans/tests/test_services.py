import logging
from datetime import timedelta
from decimal import Decimal

import ia
import pytest
from celery.exceptions import SoftTimeLimitExceeded
from cryptography.fernet import Fernet
from django.utils import timezone

from accounts.tests.factories import UserFactory
from ai_providers.tests.factories import PLAIN_API_KEY, AIProviderFactory
from lesson_plans import services
from lesson_plans.models import LessonPlan, PlanStatus
from lesson_plans.signals import generation_finished
from lesson_plans.tasks import fail_stale_generations_task, generate_lesson_plan_task

from .factories import LessonPlanFactory

pytestmark = pytest.mark.django_db


def _fake_generated_plan(**overrides) -> ia.GeneratedPlan:
    defaults = {
        "content": ia.PlanContent(
            objectives=["Compreender frações"],
            steps=[{"title": "Introdução", "duration_minutes": 10, "description": "Apresentação."}],
            resources=["Quadro"],
            assessment="Exercícios em sala.",
        ),
        "raw": {"id": "chatcmpl-test"},
        "model": "gpt-4o-mini",
        "input_tokens": 120,
        "output_tokens": 340,
        "cost": Decimal("0.001200"),
        "prompt_version": "v1",
    }
    defaults.update(overrides)
    return ia.GeneratedPlan(**defaults)


class TestRequestGeneration:
    def test_creates_plan_as_pending(self) -> None:
        teacher = UserFactory()

        lesson_plan = services.request_generation(
            teacher=teacher,
            title="Frações equivalentes",
            subject="Matemática",
            grade="7º ano",
            topic="Frações",
        )

        assert lesson_plan.teacher == teacher
        assert lesson_plan.status == PlanStatus.PENDING
        assert lesson_plan.duration_minutes == 50

    def test_defers_task_enqueue_until_transaction_commit(
        self, django_capture_on_commit_callbacks, monkeypatch
    ) -> None:
        teacher = UserFactory()
        calls = []
        monkeypatch.setattr(
            generate_lesson_plan_task, "delay", lambda lesson_plan_id: calls.append(lesson_plan_id)
        )

        with django_capture_on_commit_callbacks() as callbacks:
            lesson_plan = services.request_generation(
                teacher=teacher,
                title="Frações",
                subject="Matemática",
                grade="7º ano",
                topic="Frações",
            )
            assert calls == [], "task não deve ser enfileirada antes do commit"

        assert len(callbacks) == 1
        callbacks[0]()
        assert calls == [str(lesson_plan.id)]


class TestRunGeneration:
    def test_success_marks_completed_and_fills_metadata(self, monkeypatch) -> None:
        lesson_plan = LessonPlanFactory(status=PlanStatus.PENDING)
        fake_plan = _fake_generated_plan()
        monkeypatch.setattr(ia, "generate_lesson_plan", lambda context, settings: fake_plan)

        services.run_generation(str(lesson_plan.id))

        lesson_plan.refresh_from_db()
        assert lesson_plan.status == PlanStatus.COMPLETED
        assert lesson_plan.content == fake_plan.content.model_dump()
        assert lesson_plan.raw_response == fake_plan.raw
        assert lesson_plan.model_used == fake_plan.model
        assert lesson_plan.prompt_version == "v1"
        assert lesson_plan.input_tokens == 120
        assert lesson_plan.output_tokens == 340
        assert lesson_plan.estimated_cost == fake_plan.cost
        assert lesson_plan.generated_at is not None

    @pytest.mark.parametrize("fails", [False, True])
    def test_sends_generation_finished_when_the_plan_ends(self, monkeypatch, fails) -> None:
        lesson_plan = LessonPlanFactory(status=PlanStatus.PENDING)

        def fake_generate(context, settings):
            if fails:
                raise ia.LLMPermanentError("schema inválido")
            return _fake_generated_plan()

        monkeypatch.setattr(ia, "generate_lesson_plan", fake_generate)
        received = []

        def listener(sender, lesson_plan, **kwargs):
            received.append(lesson_plan.status)

        generation_finished.connect(listener)
        try:
            services.run_generation(str(lesson_plan.id))
        finally:
            generation_finished.disconnect(listener)

        assert received == [PlanStatus.FAILED if fails else PlanStatus.COMPLETED]

    def test_passes_teacher_input_as_context(self, monkeypatch) -> None:
        lesson_plan = LessonPlanFactory(
            subject="História", grade="9º ano", topic="Revolução Industrial", notes="Turma agitada"
        )
        captured = {}

        def fake_generate(context, settings):
            captured.update(context)
            return _fake_generated_plan()

        monkeypatch.setattr(ia, "generate_lesson_plan", fake_generate)

        services.run_generation(str(lesson_plan.id))

        assert captured == {
            "subject": "História",
            "grade": "9º ano",
            "topic": "Revolução Industrial",
            "duration_minutes": lesson_plan.duration_minutes,
            "notes": "Turma agitada",
        }

    def test_permanent_error_marks_failed_with_message(self, monkeypatch) -> None:
        lesson_plan = LessonPlanFactory(status=PlanStatus.PENDING)

        def raise_permanent(context, settings):
            raise ia.LLMPermanentError("schema irreparável mesmo após reparo")

        monkeypatch.setattr(ia, "generate_lesson_plan", raise_permanent)

        services.run_generation(str(lesson_plan.id))

        lesson_plan.refresh_from_db()
        assert lesson_plan.status == PlanStatus.FAILED
        assert lesson_plan.error_message == "schema irreparável mesmo após reparo"

    def test_missing_llm_configuration_marks_failed_not_processing(self, monkeypatch) -> None:
        # sem mock de `ia`: é o pacote real que precisa transformar a configuração
        # ausente em `LLMPermanentError`, senão o plano fica preso em PROCESSING
        for var in ("LLM_BASE_URL", "LLM_MODEL", "LLM_API_KEY"):
            monkeypatch.delenv(var, raising=False)
        lesson_plan = LessonPlanFactory(status=PlanStatus.PENDING)

        services.run_generation(str(lesson_plan.id))

        lesson_plan.refresh_from_db()
        assert lesson_plan.status == PlanStatus.FAILED
        assert "Nenhum modelo de IA configurado" in lesson_plan.error_message

    def test_uses_the_active_provider_from_the_database(self, monkeypatch, settings) -> None:
        settings.AI_ENCRYPTION_KEY = Fernet.generate_key().decode()
        AIProviderFactory(is_active=True, model="qwen-plus")
        lesson_plan = LessonPlanFactory(status=PlanStatus.PENDING)
        received = []

        def fake_generate(context, settings):
            received.append(settings)
            return _fake_generated_plan()

        monkeypatch.setattr(ia, "generate_lesson_plan", fake_generate)

        services.run_generation(str(lesson_plan.id))

        assert received[0].model == "qwen-plus"
        assert received[0].api_key.get_secret_value() == PLAIN_API_KEY

    def test_without_active_provider_falls_back_to_environment(self, monkeypatch, settings) -> None:
        settings.AI_ENCRYPTION_KEY = Fernet.generate_key().decode()
        AIProviderFactory(is_active=False)  # cadastro inativo não conta
        lesson_plan = LessonPlanFactory(status=PlanStatus.PENDING)
        received = []

        def fake_generate(context, settings):
            received.append(settings)
            return _fake_generated_plan()

        monkeypatch.setattr(ia, "generate_lesson_plan", fake_generate)

        services.run_generation(str(lesson_plan.id))

        # `None` é o que faz o `ia` ler as variáveis `LLM_*`
        assert received == [None]

    def test_environment_fallback_reaches_the_real_ia_package(self, monkeypatch) -> None:
        # sem mock de `ia`: com `LLM_*` no ambiente, o pacote real usa o fallback
        monkeypatch.setenv("LLM_BASE_URL", "https://env.invalid/v1")
        monkeypatch.setenv("LLM_MODEL", "gpt-4o-mini")
        monkeypatch.setenv("LLM_API_KEY", "sk-env")
        received = []

        def fake_complete_chat(messages, settings):
            received.append(settings)
            raise ia.LLMPermanentError("parada do teste")

        monkeypatch.setattr("ia.client.complete_chat", fake_complete_chat)
        lesson_plan = LessonPlanFactory(status=PlanStatus.PENDING)

        services.run_generation(str(lesson_plan.id))

        assert received[0].base_url == "https://env.invalid/v1"

    def test_unreadable_provider_key_marks_failed_without_leaking_it(
        self, monkeypatch, settings
    ) -> None:
        settings.AI_ENCRYPTION_KEY = Fernet.generate_key().decode()
        AIProviderFactory(is_active=True)
        settings.AI_ENCRYPTION_KEY = Fernet.generate_key().decode()
        monkeypatch.setattr(ia, "generate_lesson_plan", pytest.fail)
        lesson_plan = LessonPlanFactory(status=PlanStatus.PENDING)

        services.run_generation(str(lesson_plan.id))

        lesson_plan.refresh_from_db()
        assert lesson_plan.status == PlanStatus.FAILED
        assert "AI_ENCRYPTION_KEY" in lesson_plan.error_message
        assert PLAIN_API_KEY not in lesson_plan.error_message

    def test_temporary_error_propagates_for_celery_to_retry(self, monkeypatch) -> None:
        lesson_plan = LessonPlanFactory(status=PlanStatus.PENDING)

        def raise_temporary(context, settings):
            raise ia.LLMTemporaryError("timeout")

        monkeypatch.setattr(ia, "generate_lesson_plan", raise_temporary)

        with pytest.raises(ia.LLMTemporaryError):
            services.run_generation(str(lesson_plan.id))

        lesson_plan.refresh_from_db()
        assert lesson_plan.status == PlanStatus.PROCESSING


class TestGenerateLessonPlanTaskConfiguration:
    def test_autoretries_only_on_temporary_error(self) -> None:
        assert generate_lesson_plan_task.autoretry_for == (ia.LLMTemporaryError,)

    def test_retries_up_to_three_times_with_backoff(self) -> None:
        assert generate_lesson_plan_task.retry_kwargs == {"max_retries": 3}
        assert generate_lesson_plan_task.retry_backoff is True

    def test_delegates_to_run_generation(self, monkeypatch) -> None:
        calls = []
        monkeypatch.setattr(
            services, "run_generation", lambda lesson_plan_id: calls.append(lesson_plan_id)
        )

        generate_lesson_plan_task.run("some-id")

        assert calls == ["some-id"]


class TestRetryGeneration:
    def test_reenqueues_when_status_is_failed(
        self, django_capture_on_commit_callbacks, monkeypatch
    ) -> None:
        lesson_plan = LessonPlanFactory(status=PlanStatus.FAILED, error_message="erro antigo")
        calls = []
        monkeypatch.setattr(
            generate_lesson_plan_task, "delay", lambda lesson_plan_id: calls.append(lesson_plan_id)
        )

        with django_capture_on_commit_callbacks(execute=True):
            result = services.retry_generation(lesson_plan=lesson_plan)

        result.refresh_from_db()
        assert result.status == PlanStatus.PENDING
        assert result.error_message == ""
        assert calls == [str(lesson_plan.id)]

    @pytest.mark.parametrize(
        "status", [PlanStatus.PENDING, PlanStatus.PROCESSING, PlanStatus.COMPLETED]
    )
    def test_rejects_retry_for_non_failed_status(self, status) -> None:
        lesson_plan = LessonPlanFactory(status=status)

        with pytest.raises(services.InvalidRetryError):
            services.retry_generation(lesson_plan=lesson_plan)


class TestGenerationTimeLimit:
    def test_caps_each_attempt_with_soft_and_hard_limits(self, settings) -> None:
        limit = settings.LESSON_PLAN_GENERATION_TIME_LIMIT

        assert generate_lesson_plan_task.soft_time_limit == limit
        assert generate_lesson_plan_task.time_limit == limit + 30

    def test_timeout_does_not_trigger_autoretry(self) -> None:
        assert SoftTimeLimitExceeded not in generate_lesson_plan_task.autoretry_for


class TestGenerationTaskOnFailure:
    def test_exhausted_retries_mark_failed_and_allow_retry(self) -> None:
        lesson_plan = LessonPlanFactory(status=PlanStatus.PROCESSING)

        generate_lesson_plan_task.on_failure(
            ia.LLMTemporaryError("503"), "task-id", (str(lesson_plan.id),), {}, None
        )

        lesson_plan.refresh_from_db()
        assert lesson_plan.status == PlanStatus.FAILED
        assert lesson_plan.error_message == services.GENERATION_FAILED_MESSAGE
        services.retry_generation(lesson_plan=lesson_plan)

    def test_soft_time_limit_marks_failed_as_timed_out(self) -> None:
        lesson_plan = LessonPlanFactory(status=PlanStatus.PROCESSING)

        generate_lesson_plan_task.on_failure(
            SoftTimeLimitExceeded(), "task-id", (str(lesson_plan.id),), {}, None
        )

        lesson_plan.refresh_from_db()
        assert lesson_plan.status == PlanStatus.FAILED
        assert lesson_plan.error_message == services.GENERATION_TIMED_OUT_MESSAGE


class TestFailGeneration:
    def test_sends_generation_finished(self) -> None:
        lesson_plan = LessonPlanFactory(status=PlanStatus.PROCESSING)
        received = []

        def handler(sender, lesson_plan, **kwargs):
            received.append(lesson_plan.id)

        generation_finished.connect(handler)
        try:
            services.fail_generation(str(lesson_plan.id))
        finally:
            generation_finished.disconnect(handler)

        assert received == [lesson_plan.id]

    def test_keeps_completed_plan_untouched(self) -> None:
        lesson_plan = LessonPlanFactory(status=PlanStatus.COMPLETED)

        services.fail_generation(str(lesson_plan.id), timed_out=True)

        lesson_plan.refresh_from_db()
        assert lesson_plan.status == PlanStatus.COMPLETED
        assert lesson_plan.error_message == ""

    def test_ignores_deleted_plan(self) -> None:
        lesson_plan = LessonPlanFactory(status=PlanStatus.PROCESSING)
        lesson_plan_id = str(lesson_plan.id)
        lesson_plan.delete()

        services.fail_generation(lesson_plan_id)


class TestFailStaleGenerations:
    def _age(self, lesson_plan, minutes: int) -> None:
        # `update()` não passa por `auto_now`, então o `updated_at` antigo fica gravado
        LessonPlan.objects.filter(id=lesson_plan.id).update(
            updated_at=timezone.now() - timedelta(minutes=minutes)
        )

    def test_fails_processing_plan_older_than_threshold(self, settings) -> None:
        settings.LESSON_PLAN_STALE_AFTER_MINUTES = 10
        stale = LessonPlanFactory(status=PlanStatus.PROCESSING)
        self._age(stale, 11)

        assert services.fail_stale_generations() == 1

        stale.refresh_from_db()
        assert stale.status == PlanStatus.FAILED
        assert stale.error_message == services.GENERATION_TIMED_OUT_MESSAGE

    def test_keeps_recent_processing_and_old_pending_plans(self, settings) -> None:
        settings.LESSON_PLAN_STALE_AFTER_MINUTES = 10
        recent = LessonPlanFactory(status=PlanStatus.PROCESSING)
        self._age(recent, 5)
        queued = LessonPlanFactory(status=PlanStatus.PENDING)
        self._age(queued, 60)

        assert services.fail_stale_generations() == 0

        recent.refresh_from_db()
        queued.refresh_from_db()
        assert recent.status == PlanStatus.PROCESSING
        assert queued.status == PlanStatus.PENDING

    def test_task_delegates_to_service(self, monkeypatch) -> None:
        monkeypatch.setattr(services, "fail_stale_generations", lambda: 3)

        assert fail_stale_generations_task.run() == 3

    def test_is_scheduled_in_beat(self, settings) -> None:
        schedule = settings.CELERY_BEAT_SCHEDULE["fail-stale-generations"]

        assert schedule["task"] == "lesson_plans.tasks.fail_stale_generations_task"


class TestGenerationLogging:
    @pytest.fixture(autouse=True)
    def capture_logs(self, caplog):
        # `LOGGING` usa `propagate=False`, e o `caplog` escuta no logger raiz
        logger = logging.getLogger("lesson_plans")
        logger.propagate = True
        caplog.set_level(logging.INFO, logger="lesson_plans")
        yield
        logger.propagate = False

    def test_enqueue_logs_only_after_commit(
        self, caplog, django_capture_on_commit_callbacks, monkeypatch
    ) -> None:
        monkeypatch.setattr(generate_lesson_plan_task, "delay", lambda *_: None)
        lesson_plan = LessonPlanFactory(status=PlanStatus.FAILED)

        with django_capture_on_commit_callbacks(execute=True):
            services.retry_generation(lesson_plan=lesson_plan)

        assert f"plano {lesson_plan.id} enfileirada" in caplog.text

    def test_success_logs_queue_wait_and_duration(self, caplog, monkeypatch) -> None:
        lesson_plan = LessonPlanFactory()
        monkeypatch.setattr(
            services.ia, "generate_lesson_plan", lambda *_, **__: _fake_generated_plan()
        )

        services.run_generation(str(lesson_plan.id))

        assert "na fila" in caplog.text
        assert "concluída em" in caplog.text
        assert "tokens=120/340" in caplog.text

    def test_temporary_error_is_logged_and_reraised(self, caplog, monkeypatch) -> None:
        lesson_plan = LessonPlanFactory()

        def fail(*_, **__):
            raise ia.LLMTemporaryError("provedor fora do ar")

        monkeypatch.setattr(services.ia, "generate_lesson_plan", fail)

        with pytest.raises(ia.LLMTemporaryError):
            services.run_generation(str(lesson_plan.id))

        assert "falha temporária" in caplog.text

    def test_permanent_error_is_logged(self, caplog, monkeypatch) -> None:
        lesson_plan = LessonPlanFactory()

        def fail(*_, **__):
            raise ia.LLMPermanentError("chave recusada")

        monkeypatch.setattr(services.ia, "generate_lesson_plan", fail)

        services.run_generation(str(lesson_plan.id))

        assert "chave recusada" in caplog.text

    def test_abandoned_generation_is_logged(self, caplog) -> None:
        lesson_plan = LessonPlanFactory(status=PlanStatus.PROCESSING)

        services.fail_generation(str(lesson_plan.id), timed_out=True)

        assert "encerrada como FAILED" in caplog.text
