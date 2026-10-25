from django.apps import AppConfig


class AiProvidersConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "ai_providers"

    def ready(self) -> None:
        # chave malformada derruba a inicialização; chave ausente não — o fallback
        # `LLM_*` continua valendo e só o uso de um provedor do banco falha
        from .crypto import validate_encryption_key

        validate_encryption_key()
