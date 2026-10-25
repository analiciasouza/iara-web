"""Criptografia da chave de API dos provedores de IA (Fernet, com `AI_ENCRYPTION_KEY`).

A chave em texto puro só existe em memória: entra por `encrypt` ao salvar e sai por
`decrypt` em `services.get_active_settings`. Nunca vai para log nem mensagem de erro.
"""

from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured


class EncryptionKeyError(Exception):
    """`AI_ENCRYPTION_KEY` ausente ou diferente da usada para criptografar a chave salva."""


def validate_encryption_key() -> None:
    """Chamada na inicialização: só uma chave presente e malformada é erro aqui."""
    if not settings.AI_ENCRYPTION_KEY:
        return
    try:
        Fernet(settings.AI_ENCRYPTION_KEY)
    except (ValueError, TypeError):
        raise ImproperlyConfigured(
            "AI_ENCRYPTION_KEY inválida: gere uma nova com o comando do .env.example."
        ) from None


def encrypt(plain_text: str) -> str:
    return _fernet().encrypt(plain_text.encode()).decode()


def decrypt(token: str) -> str:
    try:
        return _fernet().decrypt(token.encode()).decode()
    except InvalidToken:
        raise EncryptionKeyError(
            "Não foi possível ler a chave do modelo de IA: a AI_ENCRYPTION_KEY mudou. "
            "Cadastre a chave do provedor de novo."
        ) from None


def _fernet() -> Fernet:
    if not settings.AI_ENCRYPTION_KEY:
        raise EncryptionKeyError(
            "AI_ENCRYPTION_KEY não configurada: sem ela não dá para salvar nem ler a chave "
            "de um provedor de IA."
        )
    return Fernet(settings.AI_ENCRYPTION_KEY)
