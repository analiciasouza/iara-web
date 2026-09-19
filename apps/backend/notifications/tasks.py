from celery import shared_task

from . import services


@shared_task
def scan_upcoming_activities_task() -> int:
    """Entrypoint — nenhuma regra aqui, só delega a `services.scan_upcoming_activities`."""
    return services.scan_upcoming_activities()
