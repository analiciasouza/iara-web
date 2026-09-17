"""Configuração de produção.

Incompleta por decisão registrada em architecture-web.md §7 — a infraestrutura
de produção (hospedagem, storage S3-compatível, Sentry) ainda não foi
definida (ver architecture-core.md §11, pendências abertas). O que já está
fechado é aplicado abaixo; o resto é sinalizado como pendente, não decidido
aqui.
"""

import os

from .base import *  # noqa: F403

DEBUG = False

CORS_ALLOWED_ORIGINS = [
    origin.strip()
    for origin in os.environ.get("CORS_ALLOWED_ORIGINS", "").split(",")
    if origin.strip()
]  # nunca CORS_ALLOW_ALL_ORIGINS — origem explícita por variável de ambiente

# STORAGES e Sentry ficam pendentes até a infraestrutura de produção ser
# definida (architecture-core.md §11). Não decidir provedor aqui.
