from datetime import timedelta
from typing import Any

import ia
from django.conf import settings as django_settings
from django.db import transaction
from django.db.models import Prefetch
from django.utils import timezone

from ai_providers.crypto import EncryptionKeyError
from ai_providers.services import get_active_settings

from .models import FeedbackAction, LessonPlan, LessonPlanGeneration, PlanStatus
from .signals import generation_finished


class InvalidRetryError(Exception):
    """`retry_generation` chamado num plano que não está em `FAILED`."""


class InvalidFeedbackError(Exception):
    """Feedback recusado; `field` diz em qual chave do erro `VALIDATION` ele aparece."""

    def __init__(self, message: str, *, field: str = "status") -> None:
        super().__init__(message)
        self.field = field


# Campos de saída gravados na versão e espelhados no plano (ver `LessonPlan`).
_OUTPUT_FIELDS = [
    "status",
    "content",
    "error_message",
    "raw_response",
    "model_used",
    "prompt_version",
    "input_tokens",
    "output_tokens",
    "estimated_cost",
    "generated_at",
]


def lesson_plans_queryset():
    """Base de toda leitura de plano: já traz as versões para `current_generation`."""
    return LessonPlan.objects.prefetch_related(
        Prefetch("generations", queryset=LessonPlanGeneration.objects.order_by("-version"))
    )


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
    """Cria o plano e a versão 1 como `PENDING` e enfileira a geração assíncrona."""
    lesson_plan = LessonPlan.objects.create(
        teacher=teacher,
        title=title,
        subject=subject,
        grade=grade,
        topic=topic,
        duration_minutes=duration_minutes,
        notes=notes,
    )
    LessonPlanGeneration.objects.create(lesson_plan=lesson_plan, version=1)
    _enqueue(lesson_plan)
    return lesson_plan


def list_lesson_plans(*, teacher, search: str = "", subject: str = ""):
    """Planos do professor, do mais recente ao mais antigo. Filtro vazio não filtra."""
    lesson_plans = lesson_plans_queryset().filter(teacher=teacher)
    if search:
        lesson_plans = lesson_plans.filter(title__icontains=search)
    if subject:
        lesson_plans = lesson_plans.filter(subject__iexact=subject)
    return lesson_plans


def build_prompt(
    lesson_plan: LessonPlan,
    *,
    instructions: str = "",
    previous_content: dict[str, Any] | None = None,
) -> list[dict[str, str]]:
    """Mensagens enviadas à IA para gerar ou ajustar o plano.

    Sem `instructions`, o prompt usa só os campos do formulário, mesmo havendo plano
    anterior: "gerar de novo" parte do zero. O texto do prompt é escrito pelo pacote
    `ia` (regra 2); aqui só se decide o que entra no contexto.
    """
    return ia.build_prompt(
        _build_context(lesson_plan, instructions=instructions, previous_content=previous_content)
    )


def _build_context(
    lesson_plan: LessonPlan,
    *,
    instructions: str = "",
    previous_content: dict[str, Any] | None = None,
) -> dict[str, Any]:
    # dict simples com o mesmo formato de `ia.prompts.LessonPlanContext` — não importamos
    # esse submódulo interno aqui, só a superfície pública (`architecture-web.md` §8.2).
    context: dict[str, Any] = {
        "subject": lesson_plan.subject,
        "grade": lesson_plan.grade,
        "topic": lesson_plan.topic,
        "duration_minutes": lesson_plan.duration_minutes,
        "notes": lesson_plan.notes,
    }
    if instructions and previous_content:
        context["previous_content"] = previous_content
        context["refinement_instructions"] = instructions
    return context


def _prompt_input(generation: LessonPlanGeneration) -> dict[str, Any]:
    # Detalhar sempre parte da versão que recebeu o feedback, a anterior a esta.
    source = generation.source_generation
    return {
        "instructions": generation.refinement_instructions,
        "previous_content": source.content if source else None,
    }


def run_generation(lesson_plan_id: str) -> None:
    """Entrypoint chamado pela task Celery — busca pelo ID, nunca recebe o objeto ORM.

    Processa sempre a versão mais recente do plano.
    """
    lesson_plan = LessonPlan.objects.get(id=lesson_plan_id)
    generation = _latest_generation(lesson_plan)
    prompt_input = _prompt_input(generation)
    context = _build_context(lesson_plan, **prompt_input)

    generation.status = PlanStatus.PROCESSING
    generation.prompt_sent = build_prompt(lesson_plan, **prompt_input)
    generation.save(update_fields=["status", "prompt_sent", "updated_at"])
    lesson_plan.status = PlanStatus.PROCESSING
    lesson_plan.save(update_fields=["status", "updated_at"])

    try:
        # lido a cada geração: trocar o provedor ativo vale sem reiniciar o worker.
        # Sem provedor ativo, `None` faz o `ia` cair nas variáveis `LLM_*`.
        settings = get_active_settings()
        result = ia.generate_lesson_plan(context, settings=settings)
    except (ia.LLMPermanentError, EncryptionKeyError) as exc:
        _mark_failed(lesson_plan, str(exc), generation=generation)
        return

    generation.status = PlanStatus.COMPLETED
    generation.content = result.content.model_dump()
    generation.raw_response = result.raw
    generation.model_used = result.model
    generation.prompt_version = result.prompt_version
    generation.input_tokens = result.input_tokens
    generation.output_tokens = result.output_tokens
    generation.estimated_cost = result.cost
    generation.generated_at = timezone.now()
    generation.error_message = ""
    generation.save()
    _mirror_generation(lesson_plan, generation)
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


def _mark_failed(
    lesson_plan: LessonPlan, message: str, *, generation: LessonPlanGeneration | None = None
) -> None:
    # Só a versão em andamento falha; as anteriores, já concluídas, ficam intactas.
    generation = generation or _latest_generation(lesson_plan)
    if generation.status != PlanStatus.COMPLETED:
        generation.status = PlanStatus.FAILED
        generation.error_message = message
        generation.save(update_fields=["status", "error_message", "updated_at"])
    lesson_plan.status = PlanStatus.FAILED
    lesson_plan.error_message = message
    lesson_plan.save(update_fields=["status", "error_message", "updated_at"])
    generation_finished.send(sender=LessonPlan, lesson_plan=lesson_plan)


def retry_generation(*, lesson_plan: LessonPlan) -> LessonPlan:
    """Só reenfileira planos em `FAILED` — outro status significa retry indevido.

    Repete a mesma versão que falhou, sem criar outra nem contar no limite de regenerações.
    """
    if lesson_plan.status != PlanStatus.FAILED:
        raise InvalidRetryError("Só é possível reenfileirar planos com status FAILED.")

    generation = _latest_generation(lesson_plan)
    generation.status = PlanStatus.PENDING
    generation.error_message = ""
    generation.save(update_fields=["status", "error_message", "updated_at"])
    lesson_plan.status = PlanStatus.PENDING
    lesson_plan.error_message = ""
    lesson_plan.save(update_fields=["status", "error_message", "updated_at"])
    _enqueue(lesson_plan)
    return lesson_plan


def submit_feedback(
    *,
    lesson_plan: LessonPlan,
    action: str,
    instructions: str = "",
    generation_id=None,
) -> LessonPlan:
    """Registra o feedback na versão mais recente e, se pedido, enfileira a próxima.

    `APPROVE` aprova a versão; `REJECT` gera de novo só com os campos do formulário;
    `REFINE` ajusta a versão atual conforme `instructions`. O lock no plano faz um
    duplo clique ver a nova versão ainda `PENDING` e ser recusado, sem gerar duas vezes.
    """
    with transaction.atomic():
        lesson_plan = LessonPlan.objects.select_for_update().get(pk=lesson_plan.pk)
        current = _latest_generation(lesson_plan)
        _ensure_accepts_feedback(lesson_plan, current, generation_id)
        if action != FeedbackAction.APPROVE:
            _ensure_below_regeneration_limit(current)

        current.feedback = action
        current.feedback_at = timezone.now()
        current.save(update_fields=["feedback", "feedback_at", "updated_at"])

        if action == FeedbackAction.APPROVE:
            lesson_plan.approved_generation = current
            lesson_plan.save(update_fields=["approved_generation", "updated_at"])
        else:
            LessonPlanGeneration.objects.create(
                lesson_plan=lesson_plan,
                version=current.version + 1,
                source_generation=current,
                refinement_instructions=instructions if action == FeedbackAction.REFINE else "",
            )
            lesson_plan.status = PlanStatus.PENDING
            lesson_plan.error_message = ""
            lesson_plan.save(update_fields=["status", "error_message", "updated_at"])
            _enqueue(lesson_plan)

    return lesson_plans_queryset().get(pk=lesson_plan.pk)


def _ensure_accepts_feedback(
    lesson_plan: LessonPlan, current: LessonPlanGeneration, generation_id
) -> None:
    if generation_id is not None and str(generation_id) != str(current.id):
        raise InvalidFeedbackError("Só a versão mais recente do plano pode receber feedback.")
    if current.feedback or lesson_plan.approved_generation_id is not None:
        raise InvalidFeedbackError("Esta versão do plano já recebeu feedback.")
    if current.status != PlanStatus.COMPLETED or lesson_plan.status != PlanStatus.COMPLETED:
        raise InvalidFeedbackError("O plano só recebe feedback depois que a geração termina.")


def _ensure_below_regeneration_limit(current: LessonPlanGeneration) -> None:
    limit = django_settings.LESSON_PLAN_MAX_REGENERATIONS
    # a versão 1 é a geração original; as demais são regenerações
    if current.version - 1 >= limit:
        raise InvalidFeedbackError(
            f"Este plano já foi gerado de novo {limit} vezes, o máximo permitido. "
            "Aprove a versão atual ou crie um novo plano.",
            field="action",
        )


def _latest_generation(lesson_plan: LessonPlan) -> LessonPlanGeneration:
    return lesson_plan.generations.order_by("-version").first()


def _mirror_generation(lesson_plan: LessonPlan, generation: LessonPlanGeneration) -> None:
    for field in _OUTPUT_FIELDS:
        setattr(lesson_plan, field, getattr(generation, field))
    lesson_plan.save(update_fields=[*_OUTPUT_FIELDS, "updated_at"])


def _enqueue(lesson_plan: LessonPlan) -> None:
    # import local: evita ciclo com `tasks.py`, que importa este módulo para delegar
    # `run_generation` (tasks.py é o entrypoint fino, services.py concentra a regra).
    from .tasks import generate_lesson_plan_task

    transaction.on_commit(lambda: generate_lesson_plan_task.delay(str(lesson_plan.id)))
