from datetime import timedelta

import ia
from django.conf import settings as django_settings
from django.db import transaction
from django.utils import timezone

from ai_providers.crypto import EncryptionKeyError
from ai_providers.services import get_active_settings

from .models import LessonPlan, LessonPlanFeedback, PlanStatus
from .signals import generation_finished


class InvalidRetryError(Exception):
    """`retry_generation` chamado num plano que não está em `FAILED`."""


class PlanNotCompletedError(Exception):
    """Avaliação ou refinamento pedido num plano que não está em `COMPLETED`."""


class RefinementSourceMissingError(Exception):
    """O plano original foi apagado antes de o refinamento ser gerado."""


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
    lesson_plans = LessonPlan.objects.filter(teacher=teacher).select_related("feedback")
    if search:
        lesson_plans = lesson_plans.filter(title__icontains=search)
    if subject:
        lesson_plans = lesson_plans.filter(subject__iexact=subject)
    return lesson_plans


def save_feedback(
    *, lesson_plan: LessonPlan, rating: str, comment: str = ""
) -> LessonPlanFeedback:
    """Cria ou substitui a avaliação: cada plano tem no máximo uma."""
    if lesson_plan.status != PlanStatus.COMPLETED:
        raise PlanNotCompletedError("Só é possível avaliar planos concluídos.")

    feedback, _ = LessonPlanFeedback.objects.update_or_create(
        lesson_plan=lesson_plan, defaults={"rating": rating, "comment": comment}
    )
    return feedback


def request_refinement(*, lesson_plan: LessonPlan, instructions: str) -> LessonPlan:
    """Cria um novo plano a partir de um concluído; o original nunca é alterado."""
    if lesson_plan.status != PlanStatus.COMPLETED:
        raise PlanNotCompletedError("Só é possível refinar planos concluídos.")

    refined_plan = LessonPlan.objects.create(
        teacher=lesson_plan.teacher,
        title=lesson_plan.title,
        subject=lesson_plan.subject,
        grade=lesson_plan.grade,
        topic=lesson_plan.topic,
        duration_minutes=lesson_plan.duration_minutes,
        notes=lesson_plan.notes,
        refined_from=lesson_plan,
        refinement_instructions=instructions,
    )
    _enqueue(refined_plan)
    return refined_plan


def run_generation(lesson_plan_id: str) -> None:
    """Entrypoint chamado pela task Celery — busca pelo ID, nunca recebe o objeto ORM."""
    lesson_plan = LessonPlan.objects.get(id=lesson_plan_id)
    lesson_plan.status = PlanStatus.PROCESSING
    lesson_plan.save(update_fields=["status", "updated_at"])

    try:
        context = _generation_context(lesson_plan)
        # lido a cada geração: trocar o provedor ativo vale sem reiniciar o worker.
        # Sem provedor ativo, `None` faz o `ia` cair nas variáveis `LLM_*`.
        settings = get_active_settings()
        result = ia.generate_lesson_plan(context, settings=settings)
    except (ia.LLMPermanentError, EncryptionKeyError, RefinementSourceMissingError) as exc:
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
    generation_finished.send(sender=LessonPlan, lesson_plan=lesson_plan)


def _generation_context(lesson_plan: LessonPlan) -> dict:
    # dict simples com o mesmo formato de `ia.prompts.LessonPlanContext` — não importamos
    # esse submódulo interno aqui, só a superfície pública (`architecture-web.md` §8.2).
    context = {
        "subject": lesson_plan.subject,
        "grade": lesson_plan.grade,
        "topic": lesson_plan.topic,
        "duration_minutes": lesson_plan.duration_minutes,
        "notes": lesson_plan.notes,
    }
    if not lesson_plan.refinement_instructions:
        return context

    # gerar do zero aqui descartaria o pedido do professor sem ele saber
    if lesson_plan.refined_from is None:
        raise RefinementSourceMissingError(
            "O plano original foi apagado. Peça o ajuste a partir de outro plano."
        )
    return {
        **context,
        "previous_content": lesson_plan.refined_from.content,
        "refinement_instructions": lesson_plan.refinement_instructions,
    }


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

    transaction.on_commit(lambda: generate_lesson_plan_task.delay(str(lesson_plan.id)))
