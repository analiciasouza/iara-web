from django.dispatch import receiver

from lesson_plans.signals import generation_finished

from . import services


@receiver(generation_finished, dispatch_uid="notifications.lesson_plan_finished")
def on_lesson_plan_finished(sender, lesson_plan, **kwargs) -> None:
    """Entrypoint — nenhuma regra aqui, só delega a `services.notify_lesson_plan_finished`."""
    services.notify_lesson_plan_finished(lesson_plan)
