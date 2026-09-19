from accounts.models import Role, User
from lesson_plans.models import LessonPlan, PlanStatus


def summary() -> dict:
    """Os três números do painel admin — sem filtro, sem exportação (prd.md §4.5)."""
    total = LessonPlan.objects.count()
    completed = LessonPlan.objects.filter(status=PlanStatus.COMPLETED).count()
    return {
        "active_teachers": User.objects.filter(role=Role.TEACHER, is_active=True).count(),
        "lesson_plans_generated": total,
        "success_rate": round(completed / total * 100, 1) if total else 0.0,
    }
