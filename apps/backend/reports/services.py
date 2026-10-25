import csv
import io
from datetime import date, datetime, time, timedelta

from django.db.models import Avg, Count, F, Max, Prefetch, Q
from django.utils import timezone

from accounts.models import Institution, Membership, Role, User
from lesson_plans.models import LessonPlan, PlanStatus
from schedule.models import Activity, Lesson

# Excel em pt-BR abre `;` em colunas e só reconhece acento com o BOM do UTF-8.
CSV_DELIMITER = ";"
CSV_BOM = "\ufeff"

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
    return {
        **counts,
        "success_rate": _rate(counts["completed"], counts["total"]),
        "average_generation_seconds": (
            round(average.total_seconds(), 1) if average is not None else None
        ),
        "by_subject": _breakdown(lesson_plans, "subject"),
        "by_grade": _breakdown(lesson_plans, "grade"),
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


def _local_datetime(value: datetime | None) -> str:
    return timezone.localtime(value).strftime("%d/%m/%Y %H:%M") if value else ""


def _decimal(value: float) -> str:
    # Vírgula decimal: com ponto, o Excel em pt-BR lê o número como texto ou data.
    return f"{value:.1f}".replace(".", ",")


def _to_csv(header: list[str], rows) -> str:
    buffer = io.StringIO()
    writer = csv.writer(buffer, delimiter=CSV_DELIMITER)
    writer.writerow(header)
    writer.writerows(rows)
    return CSV_BOM + buffer.getvalue()


def lesson_plans_csv(**filters) -> str:
    """Um plano por linha, do mais antigo ao mais recente."""
    lesson_plans = (
        filtered_lesson_plans(**filters).select_related("teacher").distinct().order_by("created_at")
    )
    rows = (
        [
            _local_datetime(plan.created_at),
            plan.teacher.name,
            plan.teacher.email,
            plan.subject,
            plan.grade,
            plan.topic,
            plan.get_status_display(),
            plan.model_used,
            (
                _decimal((plan.generated_at - plan.created_at).total_seconds())
                if plan.status == PlanStatus.COMPLETED and plan.generated_at
                else ""
            ),
        ]
        for plan in lesson_plans
    )
    return _to_csv(
        [
            "Data",
            "Professor",
            "E-mail",
            "Disciplina",
            "Série",
            "Tema",
            "Status",
            "Modelo de IA",
            "Tempo de geração (s)",
        ],
        rows,
    )


def teacher_usage_csv(**filters) -> str:
    rows = (
        [
            teacher.name,
            teacher.email,
            "Ativo" if teacher.is_active else "Inativo",
            " | ".join(institution_names(teacher)),
            teacher.lesson_plans_count,
            teacher.completed_lesson_plans_count,
            _local_datetime(teacher.last_lesson_plan_at),
        ]
        for teacher in teacher_usage(**filters)
    )
    return _to_csv(
        [
            "Professor",
            "E-mail",
            "Status",
            "Instituições",
            "Planos no período",
            "Planos concluídos",
            "Último plano",
        ],
        rows,
    )
