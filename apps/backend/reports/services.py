from accounts.models import Role, User
from lesson_plans.models import LessonPlan, PlanStatus
from schedule.models import Activity, Lesson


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
