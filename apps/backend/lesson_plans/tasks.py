import ia
from celery import Task, shared_task
from celery.exceptions import SoftTimeLimitExceeded
from django.conf import settings

from . import services


class GenerationTask(Task):
    def on_failure(self, exc, task_id, args, kwargs, einfo) -> None:
        # chega aqui quando as tentativas acabam ou o tempo estoura: sem isso o plano
        # ficaria em PROCESSING para sempre e o `/retry/` recusaria
        services.fail_generation(args[0], timed_out=isinstance(exc, SoftTimeLimitExceeded))


@shared_task(
    bind=True,
    base=GenerationTask,
    autoretry_for=(ia.LLMTemporaryError,),
    retry_backoff=True,
    retry_kwargs={"max_retries": 3},
    soft_time_limit=settings.LESSON_PLAN_GENERATION_TIME_LIMIT,
    # margem para o `on_failure` gravar o FAILED antes de o processo ser morto
    time_limit=settings.LESSON_PLAN_GENERATION_TIME_LIMIT + 30,
)
def generate_lesson_plan_task(self, lesson_plan_id: str) -> None:
    """Entrypoint — nenhuma regra aqui, só delega a `services.run_generation`."""
    services.run_generation(lesson_plan_id)


@shared_task
def fail_stale_generations_task() -> int:
    """Entrypoint — nenhuma regra aqui, só delega a `services.fail_stale_generations`."""
    return services.fail_stale_generations()
