"""Regra de negócio de `notifications` — sem `rest_framework`, sem `Request`/`Response`.

Importa `schedule` e `lesson_plans` de propósito: `notifications` conhece os dois, o
inverso não é permitido (architecture-web.md §3.4). O cronograma não sabe que push
existe, e o plano de aula só avisa que terminou pelo sinal `generation_finished`.
"""

from datetime import timedelta

from django.db import transaction
from django.utils import timezone

import integrations.push as push
from accounts.models import User
from lesson_plans.models import LessonPlan, PlanStatus
from schedule.models import Activity

from .models import Notification, NotificationKind, PushDevice

# A janela (5 min) precisa ser >= o intervalo do beat (5 min, ver `CELERY_BEAT_SCHEDULE`)
# — se o beat atrasar, a varredura seguinte ainda cobre o que ficou para trás
# (architecture-web.md §4.6).
WINDOW_START = timedelta(minutes=25)
WINDOW_END = timedelta(minutes=30)

REMINDER_TITLE = "Lembrete de atividade"

_LESSON_PLAN_NOTIFICATIONS = {
    PlanStatus.COMPLETED: (
        NotificationKind.LESSON_PLAN_COMPLETED,
        "Plano de aula pronto",
        "{title} foi gerado e já pode ser consultado.",
    ),
    PlanStatus.FAILED: (
        NotificationKind.LESSON_PLAN_FAILED,
        "Plano de aula não gerado",
        "Não foi possível gerar {title}. Tente de novo.",
    ),
}


class DeviceNotFoundError(Exception):
    """`device_id` não existe ou não pertence ao usuário informado."""


def register_device(*, user: User, expo_token: str, platform: str) -> PushDevice:
    """`update_or_create` por `expo_token` (não por `user` + token) — é isso que faz
    o token migrar de professor quando o aparelho troca de dono, em vez de duplicar."""
    device, _ = PushDevice.objects.update_or_create(
        expo_token=expo_token,
        defaults={"user": user, "platform": platform, "is_active": True},
    )
    return device


def deactivate_device(*, user: User, device_id) -> None:
    """Dispositivo de outro usuário nunca é revelado — 404, nunca 403 (regra 8 do
    CLAUDE.md, mesma lógica de `queryset-isolation` aplicada aqui via `.get(user=...)`)."""
    try:
        device = PushDevice.objects.get(id=device_id, user=user)
    except PushDevice.DoesNotExist as exc:
        raise DeviceNotFoundError("Dispositivo não encontrado.") from exc
    device.is_active = False
    device.save(update_fields=["is_active", "updated_at"])


def send_reminder(activity: Activity) -> bool:
    """Envia lembrete a todos os dispositivos ativos do professor da atividade.

    Semântica de retorno não especificada pela arquitetura — decisão sinalizada:
    devolve `True` se **pelo menos um** dispositivo aceitou o envio. Isso é o
    suficiente para `scan_upcoming_activities` gravar `notified_at` — não faz sentido
    reenviar para os dispositivos que já receberam só porque outro do mesmo professor
    falhou (o professor já foi notificado em algum aparelho).
    """
    devices = list(PushDevice.objects.filter(user=activity.teacher, is_active=True))
    if not devices:
        return False

    # O app abre a atividade pelo id ao tocar na notificação (architecture-mobile.md §7.4).
    reminder_data = {"activity_id": str(activity.id)}
    messages = [
        push.PushMessage(
            token=device.expo_token,
            title=REMINDER_TITLE,
            body=activity.title,
            data=reminder_data,
        )
        for device in devices
    ]
    results = push.send_push_messages(messages)

    device_by_token = {device.expo_token: device for device in devices}
    accepted = False
    unregistered_ids = []
    for result in results:
        if result.accepted:
            accepted = True
        elif result.error == push.DEVICE_NOT_REGISTERED:
            unregistered_ids.append(device_by_token[result.token].id)

    if unregistered_ids:
        PushDevice.objects.filter(id__in=unregistered_ids).update(is_active=False)

    return accepted


def scan_upcoming_activities() -> int:
    """Varredura periódica idempotente — replica architecture-web.md §4.6 exatamente.

    `notified_at` só é gravado após envio aceito: falha temporária deixa o campo nulo
    e a próxima varredura tenta de novo.
    """
    now = timezone.now()
    activities = Activity.objects.filter(
        starts_at__gte=now + WINDOW_START,
        starts_at__lt=now + WINDOW_END,
        notified_at__isnull=True,
        is_done=False,
        reminder_enabled=True,
    ).select_related("teacher")

    sent = 0
    for activity in activities:
        if send_reminder(activity):
            # Gravado junto com `notified_at`: o sino mostra o lembrete uma vez só, mesmo
            # que a varredura seguinte encontre a mesma atividade.
            with transaction.atomic():
                activity.notified_at = timezone.now()
                activity.save(update_fields=["notified_at", "updated_at"])
                Notification.objects.create(
                    user=activity.teacher,
                    kind=NotificationKind.ACTIVITY_REMINDER,
                    title=REMINDER_TITLE,
                    message=activity.title,
                )
            sent += 1
    return sent


def notify_lesson_plan_finished(lesson_plan: LessonPlan) -> Notification | None:
    """Registra no sino o fim da geração. Outro status não gera notificação."""
    template = _LESSON_PLAN_NOTIFICATIONS.get(lesson_plan.status)
    if template is None:
        return None
    kind, title, message = template
    return Notification.objects.create(
        user=lesson_plan.teacher,
        kind=kind,
        title=title,
        message=message.format(title=lesson_plan.title),
    )


def list_notifications(*, user: User):
    return Notification.objects.filter(user=user).order_by("-created_at")
