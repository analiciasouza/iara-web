"""Regra de negócio de `schedule` — sem `rest_framework`, sem `Request`/`Response`."""

from accounts.models import User
from lesson_plans.models import LessonPlan

from .models import Activity, Lesson


class InvalidLessonPlanReferenceError(Exception):
    """`lesson_plan_id` não existe ou pertence a outro professor."""


class InvalidLessonReferenceError(Exception):
    """`lesson_id` não existe ou pertence a outro professor."""


class MissingLessonTitleError(Exception):
    """Aula sem título e sem disciplina: não há o que mostrar no card."""


def _resolve_lesson_plan(*, teacher: User, lesson_plan_id) -> LessonPlan | None:
    """Só resolve planos do próprio professor — nunca revela que um ID de outro existe."""
    if lesson_plan_id is None:
        return None
    try:
        return LessonPlan.objects.get(id=lesson_plan_id, teacher=teacher)
    except LessonPlan.DoesNotExist as exc:
        raise InvalidLessonPlanReferenceError("Plano de aula não encontrado.") from exc


def _resolve_lesson(*, teacher: User, lesson_id) -> Lesson | None:
    """Só resolve aulas do próprio professor — mesma lógica de `_resolve_lesson_plan`."""
    if lesson_id is None:
        return None
    try:
        return Lesson.objects.get(id=lesson_id, teacher=teacher)
    except Lesson.DoesNotExist as exc:
        raise InvalidLessonReferenceError("Aula não encontrada.") from exc


def create_lesson(
    *, teacher: User, title: str = "", subject: str = "", lesson_plan_id=None, **data
) -> Lesson:
    """O design do app só pede a disciplina: sem título, a aula leva o nome dela."""
    title = title.strip() or subject.strip()
    if not title:
        raise MissingLessonTitleError("Informe o título ou a disciplina.")
    lesson_plan = _resolve_lesson_plan(teacher=teacher, lesson_plan_id=lesson_plan_id)
    return Lesson.objects.create(
        teacher=teacher, lesson_plan=lesson_plan, title=title, subject=subject, **data
    )


def update_lesson(*, lesson: Lesson, **data) -> Lesson:
    """Update parcial — cancelar é só `update_lesson(lesson=lesson, is_canceled=True)`."""
    if "lesson_plan_id" in data:
        lesson.lesson_plan = _resolve_lesson_plan(
            teacher=lesson.teacher, lesson_plan_id=data.pop("lesson_plan_id")
        )
    for field, value in data.items():
        setattr(lesson, field, value)
    lesson.save()
    return lesson


def list_lessons(*, teacher: User, starts_after, starts_before):
    """`starts_after`/`starts_before` são obrigatórios — a view valida a ausência."""
    return Lesson.objects.filter(
        teacher=teacher, starts_at__gte=starts_after, starts_at__lte=starts_before
    ).order_by("starts_at")


def list_activities(*, teacher: User, has_lesson: bool | None = None):
    """`has_lesson` `None` não filtra; `True` só com aula; `False` só avulsas."""
    activities = Activity.objects.filter(teacher=teacher)
    if has_lesson is not None:
        activities = activities.filter(lesson__isnull=not has_lesson)
    return activities.order_by("starts_at")


def create_activity(*, teacher: User, lesson_id=None, **data) -> Activity:
    lesson = _resolve_lesson(teacher=teacher, lesson_id=lesson_id)
    return Activity.objects.create(teacher=teacher, lesson=lesson, **data)


def update_activity(*, activity: Activity, **data) -> Activity:
    """Update parcial — concluir é só `update_activity(activity=activity, is_done=True)`."""
    if "lesson_id" in data:
        activity.lesson = _resolve_lesson(
            teacher=activity.teacher, lesson_id=data.pop("lesson_id")
        )
    previous_remind_at = activity.remind_at
    for field, value in data.items():
        setattr(activity, field, value)
    activity.save()
    if activity.remind_at != previous_remind_at:
        # Remarcar a atividade (ou mudar a antecedência) rearma o lembrete; sem isso, uma
        # atividade já avisada e adiada nunca seria lembrada de novo.
        activity.notified_at = None
        activity.save(update_fields=["notified_at", "updated_at"])
    return activity
