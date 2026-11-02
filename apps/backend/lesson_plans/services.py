import logging
import time
from datetime import timedelta

import ia
from django.conf import settings as django_settings
from django.db import transaction
from django.utils import timezone

from ai_providers.crypto import EncryptionKeyError
from ai_providers.services import get_active_settings

from .models import LessonPlan, PlanStatus
from .signals import generation_finished

logger = logging.getLogger(__name__)


class InvalidRetryError(Exception):
    """`retry_generation` chamado num plano que não está em `FAILED`."""


def request_generation(
    *,
    teacher,
    title: str,
    subject: str,
    grade: str,
    topic: str,
    duration_minutes: int = 50,
    notes: str = "",
) -> LessonPlan:
    """Cria o plano como `PENDING` e enfileira a geração assíncrona."""
    lesson_plan = LessonPlan.objects.create(
        teacher=teacher,
        title=title,
        subject=subject,
        grade=grade,
        topic=topic,
        duration_minutes=duration_minutes,
        notes=notes,
    )
    _enqueue(lesson_plan)
    return lesson_plan


def list_lesson_plans(*, teacher, search: str = "", subject: str = ""):
    """Planos do professor, do mais recente ao mais antigo. Filtro vazio não filtra."""
    lesson_plans = LessonPlan.objects.filter(teacher=teacher)
    if search:
        lesson_plans = lesson_plans.filter(title__icontains=search)
    if subject:
        lesson_plans = lesson_plans.filter(subject__iexact=subject)
    return lesson_plans


def run_generation(lesson_plan_id: str) -> None:
    """Entrypoint chamado pela task Celery — busca pelo ID, nunca recebe o objeto ORM."""
    lesson_plan = LessonPlan.objects.get(id=lesson_plan_id)
    # `updated_at` ainda é o do enfileiramento: a diferença separa demora da fila
    # (worker parado ou ocupado) de demora do provedor de IA.
    queued_seconds = (timezone.now() - lesson_plan.updated_at).total_seconds()
    logger.info("Geração do plano %s iniciada após %.1fs na fila.", lesson_plan_id, queued_seconds)
    lesson_plan.status = PlanStatus.PROCESSING
    lesson_plan.save(update_fields=["status", "updated_at"])

    # dict simples com o mesmo formato de `ia.prompts.LessonPlanContext` — não importamos
    # esse submódulo interno aqui, só a superfície pública (`architecture-web.md` §8.2).
    context = {
        "subject": lesson_plan.subject,
        "grade": lesson_plan.grade,
        "topic": lesson_plan.topic,
        "duration_minutes": lesson_plan.duration_minutes,
        "notes": lesson_plan.notes,
    }

    started = time.perf_counter()
    try:
        # lido a cada geração: trocar o provedor ativo vale sem reiniciar o worker.
        # Sem provedor ativo, `None` faz o `ia` cair nas variáveis `LLM_*`.
        settings = get_active_settings()
        result = ia.generate_lesson_plan(context, settings=settings)
    except ia.LLMTemporaryError as exc:
        logger.warning(
            "Geração do plano %s com falha temporária após %.1fs: %s",
            lesson_plan_id,
            time.perf_counter() - started,
            exc,
        )
        raise
    except (ia.LLMPermanentError, EncryptionKeyError) as exc:
        logger.warning(
            "Geração do plano %s falhou após %.1fs: %s",
            lesson_plan_id,
            time.perf_counter() - started,
            exc,
        )
        lesson_plan.status = PlanStatus.FAILED
        lesson_plan.error_message = str(exc)
        lesson_plan.save()
        generation_finished.send(sender=LessonPlan, lesson_plan=lesson_plan)
        return

    lesson_plan.status = PlanStatus.COMPLETED
    lesson_plan.content = result.content.model_dump()
    lesson_plan.raw_response = result.raw
    lesson_plan.model_used = result.model
    lesson_plan.prompt_version = result.prompt_version
    lesson_plan.input_tokens = result.input_tokens
    lesson_plan.output_tokens = result.output_tokens
    lesson_plan.estimated_cost = result.cost
    lesson_plan.generated_at = timezone.now()
    lesson_plan.save()
    logger.info(
        "Geração do plano %s concluída em %.1fs (modelo=%s, tokens=%d/%d).",
        lesson_plan_id,
        time.perf_counter() - started,
        result.model,
        result.input_tokens,
        result.output_tokens,
    )
    generation_finished.send(sender=LessonPlan, lesson_plan=lesson_plan)


GENERATION_FAILED_MESSAGE = "A IA não respondeu. Tente gerar novamente."
GENERATION_TIMED_OUT_MESSAGE = "A geração excedeu o tempo limite. Tente gerar novamente."


def fail_generation(lesson_plan_id: str, *, timed_out: bool = False) -> None:
    """Fecha em `FAILED` a geração que a task abandonou, liberando o `/retry/`.

    Plano já concluído fica como está: a falha pode ter vindo depois do `save()`.
    """
    lesson_plan = LessonPlan.objects.filter(id=lesson_plan_id).first()
    if lesson_plan is None or lesson_plan.status == PlanStatus.COMPLETED:
        return
    _mark_failed(
        lesson_plan,
        GENERATION_TIMED_OUT_MESSAGE if timed_out else GENERATION_FAILED_MESSAGE,
    )


def fail_stale_generations() -> int:
    """Varredura idempotente: plano em `PROCESSING` parado demais teve o worker morto.

    `PENDING` fica de fora: a mensagem ainda está na fila e roda quando o worker voltar.
    """
    cutoff = timezone.now() - timedelta(minutes=django_settings.LESSON_PLAN_STALE_AFTER_MINUTES)
    stale = LessonPlan.objects.filter(status=PlanStatus.PROCESSING, updated_at__lt=cutoff)
    count = 0
    for lesson_plan in stale:
        _mark_failed(lesson_plan, GENERATION_TIMED_OUT_MESSAGE)
        count += 1
    return count


def _mark_failed(lesson_plan: LessonPlan, message: str) -> None:
    logger.warning("Geração do plano %s encerrada como FAILED: %s", lesson_plan.id, message)
    lesson_plan.status = PlanStatus.FAILED
    lesson_plan.error_message = message
    lesson_plan.save(update_fields=["status", "error_message", "updated_at"])
    generation_finished.send(sender=LessonPlan, lesson_plan=lesson_plan)


def retry_generation(*, lesson_plan: LessonPlan) -> LessonPlan:
    """Só reenfileira planos em `FAILED` — outro status significa retry indevido."""
    if lesson_plan.status != PlanStatus.FAILED:
        raise InvalidRetryError("Só é possível reenfileirar planos com status FAILED.")

    lesson_plan.status = PlanStatus.PENDING
    lesson_plan.error_message = ""
    lesson_plan.save(update_fields=["status", "error_message", "updated_at"])
    _enqueue(lesson_plan)
    return lesson_plan


def _enqueue(lesson_plan: LessonPlan) -> None:
    # import local: evita ciclo com `tasks.py`, que importa este módulo para delegar
    # `run_generation` (tasks.py é o entrypoint fino, services.py concentra a regra).
    from .tasks import generate_lesson_plan_task

    lesson_plan_id = str(lesson_plan.id)

    def dispatch() -> None:
        generate_lesson_plan_task.delay(lesson_plan_id)
        # sai no processo web: sem worker ligado, é a única linha que aparece
        logger.info("Geração do plano %s enfileirada; aguardando o worker.", lesson_plan_id)

    transaction.on_commit(dispatch)
