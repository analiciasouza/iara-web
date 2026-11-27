"""Fronteira com o Expo Push — ver `architecture-web.md` §2 e §3.4.

Superfície pública: nenhum domínio importa `integrations.push.client` diretamente,
só o que está exportado aqui.
"""

from .client import DEVICE_NOT_REGISTERED, PushMessage, PushResult, send_push_messages

__all__ = [
    "DEVICE_NOT_REGISTERED",
    "PushMessage",
    "PushResult",
    "send_push_messages",
]
