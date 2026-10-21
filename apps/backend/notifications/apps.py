from django.apps import AppConfig


class NotificationsConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "notifications"

    def ready(self) -> None:
        # Conecta os receivers de sinais de outros apps (`generation_finished`).
        from . import receivers  # noqa: F401
