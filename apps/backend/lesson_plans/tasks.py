import ia
from celery import shared_task

from . import services


@shared_task(
    bind=True,
    autoretry_for=(ia.LLMTemporaryError,),
    retry_backoff=True,
    retry_kwargs={"max_retries": 3},
)
def generate_lesson_plan_task(self, lesson_plan_id: str) -> None:
    """Entrypoint — nenhuma regra aqui, só delega a `services.run_generation`."""
    services.run_generation(lesson_plan_id)
