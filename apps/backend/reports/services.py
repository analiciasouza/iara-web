from dataclasses import dataclass
from datetime import date, datetime, time, timedelta

from django.db.models import Avg, Count, F, Max, Prefetch, Q
from django.utils import timezone

from accounts.models import Institution, Membership, Role, User
from lesson_plans.models import FeedbackRating, LessonPlan, PlanStatus
from schedule.models import Activity, Lesson

_IN_PROGRESS = (PlanStatus.PENDING, PlanStatus.PROCESSING)


def summary() -> dict:
    """Os três números do painel admin — sem filtro, sem exportação (prd.md §4.5)."""
    total = LessonPlan.objects.count()
    completed = LessonPlan.objects.filter(status=PlanStatus.COMPLETED).count()
    return {
        "active_teachers": User.objects.filter(role=Role.TEACHER, is_active=True).count(),
        "lesson_plans_generated": total,
        "success_rate": round(completed / total * 100, 1) if total else 0.0,
    }


def daily_summary(*, teacher: User, starts_after, starts_before) -> dict:
    """Contadores de "Atividade do dia". O intervalo vem do app: o "hoje" é o do celular.

    Planos contam em qualquer status; aulas canceladas ficam de fora; atividades contam
    concluídas ou não.
    """
    return {
        "lesson_plans": LessonPlan.objects.filter(
            teacher=teacher, created_at__gte=starts_after, created_at__lte=starts_before
        ).count(),
        "lessons": Lesson.objects.filter(
            teacher=teacher,
            is_canceled=False,
            starts_at__gte=starts_after,
            starts_at__lte=starts_before,
        ).count(),
        "activities": Activity.objects.filter(
            teacher=teacher, starts_at__gte=starts_after, starts_at__lte=starts_before
        ).count(),
    }


def _period_bounds(start_date: date | None, end_date: date | None):
    """Datas do painel, inclusivas, no fuso do servidor -> limites em datetime.

    O fim vira o início do dia seguinte (exclusivo) para não perder o último dia.
    """
    start = timezone.make_aware(datetime.combine(start_date, time.min)) if start_date else None
    end = (
        timezone.make_aware(datetime.combine(end_date + timedelta(days=1), time.min))
        if end_date
        else None
    )
    return start, end


def _lesson_plan_period_filter(*, prefix: str, start_date: date | None, end_date: date | None) -> Q:
    start, end = _period_bounds(start_date, end_date)
    condition = Q()
    if start:
        condition &= Q(**{f"{prefix}created_at__gte": start})
    if end:
        condition &= Q(**{f"{prefix}created_at__lt": end})
    return condition


def filtered_lesson_plans(
    *,
    start_date: date | None = None,
    end_date: date | None = None,
    institution: Institution | None = None,
):
    """Planos do período, de professores vinculados à instituição, se houver filtro."""
    lesson_plans = LessonPlan.objects.filter(
        _lesson_plan_period_filter(prefix="", start_date=start_date, end_date=end_date)
    )
    if institution:
        # Professor em duas instituições conta nas duas: o filtro é por vínculo.
        lesson_plans = lesson_plans.filter(teacher__memberships__institution=institution)
    return lesson_plans


def _rate(part: int, total: int) -> float:
    return round(part / total * 100, 1) if total else 0.0


def _breakdown(lesson_plans, field: str) -> list[dict]:
    rows = (
        lesson_plans.values(field)
        .annotate(
            total=Count("id"),
            completed=Count("id", filter=Q(status=PlanStatus.COMPLETED)),
        )
        .order_by("-total", field)
    )
    return [
        {"name": row[field], "total": row["total"], "completed": row["completed"]} for row in rows
    ]


def _approval_by_version(lesson_plans) -> list[dict]:
    """Aprovação por `prompt_version` + `model_used`: mudar só um dos dois muda a qualidade."""
    rows = (
        lesson_plans.filter(feedback__isnull=False)
        .values("prompt_version", "model_used")
        .annotate(
            total=Count("id"),
            positive=Count("id", filter=Q(feedback__rating=FeedbackRating.POSITIVE)),
            negative=Count("id", filter=Q(feedback__rating=FeedbackRating.NEGATIVE)),
        )
        .order_by("-prompt_version", "-total", "model_used")
    )
    return [{**row, "approval_rate": _rate(row["positive"], row["total"])} for row in rows]


def lesson_plan_report(
    *,
    start_date: date | None = None,
    end_date: date | None = None,
    institution: Institution | None = None,
) -> dict:
    """Relatório de planos de aula do painel: totais, tempo médio e recortes."""
    lesson_plans = filtered_lesson_plans(
        start_date=start_date, end_date=end_date, institution=institution
    )
    counts = lesson_plans.aggregate(
        total=Count("id"),
        completed=Count("id", filter=Q(status=PlanStatus.COMPLETED)),
        failed=Count("id", filter=Q(status=PlanStatus.FAILED)),
        in_progress=Count("id", filter=Q(status__in=_IN_PROGRESS)),
    )
    average = lesson_plans.filter(
        status=PlanStatus.COMPLETED, generated_at__isnull=False
    ).aggregate(duration=Avg(F("generated_at") - F("created_at")))["duration"]
    approval = _approval_by_version(lesson_plans)
    feedback_positive = sum(row["positive"] for row in approval)
    feedback_total = sum(row["total"] for row in approval)
    return {
        **counts,
        "success_rate": _rate(counts["completed"], counts["total"]),
        "average_generation_seconds": (
            round(average.total_seconds(), 1) if average is not None else None
        ),
        "by_subject": _breakdown(lesson_plans, "subject"),
        "by_grade": _breakdown(lesson_plans, "grade"),
        "feedback_total": feedback_total,
        "feedback_positive": feedback_positive,
        "feedback_negative": feedback_total - feedback_positive,
        "approval_rate": _rate(feedback_positive, feedback_total),
        "approval_by_version": approval,
    }


def teacher_usage(
    *,
    start_date: date | None = None,
    end_date: date | None = None,
    institution: Institution | None = None,
):
    """Professores com os planos do período. Quem não gerou nenhum também aparece."""
    in_period = _lesson_plan_period_filter(
        prefix="lesson_plans__", start_date=start_date, end_date=end_date
    )
    teachers = User.objects.filter(role=Role.TEACHER)
    if institution:
        teachers = teachers.filter(memberships__institution=institution)
    return (
        teachers.annotate(
            lesson_plans_count=Count("lesson_plans", filter=in_period, distinct=True),
            completed_lesson_plans_count=Count(
                "lesson_plans",
                filter=in_period & Q(lesson_plans__status=PlanStatus.COMPLETED),
                distinct=True,
            ),
            # Último plano de todos os tempos: mostra também quem parou de usar.
            last_lesson_plan_at=Max("lesson_plans__created_at"),
        )
        .prefetch_related(
            Prefetch(
                "memberships",
                queryset=Membership.objects.select_related("institution").order_by(
                    "institution__name"
                ),
            )
        )
        .order_by("-lesson_plans_count", "name")
    )


def institution_names(teacher: User) -> list[str]:
    """Nomes das instituições do professor, a partir do `prefetch` de `teacher_usage`."""
    return [membership.institution.name for membership in teacher.memberships.all()]


@dataclass(frozen=True)
class ReportTable:
    """Tabela exportável. Os valores vão crus (data, número, texto); cada formato
    de arquivo decide como escrevê-los."""

    title: str
    filename: str
    header: list[str]
    rows: list[list]


def _generation_seconds(plan: LessonPlan) -> float | None:
    if plan.status != PlanStatus.COMPLETED or not plan.generated_at:
        return None
    return round((plan.generated_at - plan.created_at).total_seconds(), 1)


def _feedback_cells(plan: LessonPlan) -> list[str | None]:
    feedback = getattr(plan, "feedback", None)
    return [feedback.get_rating_display(), feedback.comment] if feedback else [None, None]


def lesson_plans_table(**filters) -> ReportTable:
    """Um plano por linha, do mais antigo ao mais recente."""
    lesson_plans = (
        filtered_lesson_plans(**filters)
        .select_related("teacher", "feedback")
        .distinct()
        .order_by("created_at")
    )
    return ReportTable(
        title="Planos de aula",
        filename="relatorio-planos",
        header=[
            "Data",
            "Professor",
            "E-mail",
            "Disciplina",
            "Série",
            "Tema",
            "Status",
            "Modelo de IA",
            "Tempo de geração (s)",
            "Avaliação",
            "Comentário da avaliação",
        ],
        rows=[
            [
                plan.created_at,
                plan.teacher.name,
                plan.teacher.email,
                plan.subject,
                plan.grade,
                plan.topic,
                plan.get_status_display(),
                plan.model_used,
                _generation_seconds(plan),
                *_feedback_cells(plan),
            ]
            for plan in lesson_plans
        ],
    )


def teacher_usage_table(**filters) -> ReportTable:
    return ReportTable(
        title="Uso por professor",
        filename="relatorio-professores",
        header=[
            "Professor",
            "E-mail",
            "Status",
            "Instituições",
            "Planos no período",
            "Planos concluídos",
            "Último plano",
        ],
        rows=[
            [
                teacher.name,
                teacher.email,
                "Ativo" if teacher.is_active else "Inativo",
                " | ".join(institution_names(teacher)),
                teacher.lesson_plans_count,
                teacher.completed_lesson_plans_count,
                teacher.last_lesson_plan_at,
            ]
            for teacher in teacher_usage(**filters)
        ],
    )
