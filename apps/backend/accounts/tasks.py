from celery import shared_task

from . import services


@shared_task(
    autoretry_for=(services.PasswordEmailTemporaryError,),
    retry_backoff=True,
    retry_kwargs={"max_retries": 3},
)
def send_password_email_task(user_id: str, kind: str) -> None:
    """Entrypoint — nenhuma regra aqui, só delega a `services.send_password_email`."""
    services.send_password_email(user_id=user_id, kind=kind)
