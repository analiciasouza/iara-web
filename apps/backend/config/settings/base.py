"""Configuração compartilhada por todos os ambientes.

`dev.py` e `prod.py` importam tudo daqui com `from .base import *` e
sobrescrevem apenas o que muda entre ambientes.
"""

import os
from datetime import timedelta
from pathlib import Path

from celery.schedules import crontab
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent.parent

load_dotenv(BASE_DIR / ".env")

SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "insecure-dev-key-change-me")

ALLOWED_HOSTS = [
    host.strip()
    for host in os.environ.get("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",")
    if host.strip()
]

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "rest_framework_simplejwt.token_blacklist",
    "drf_spectacular",
    "corsheaders",
    "core",
    "accounts",
    "lesson_plans",
    "schedule",
    "wellbeing",
    "notifications",
    "reports",
    "ai_providers",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.environ.get("DATABASE_NAME", "professores_ia"),
        "USER": os.environ.get("DATABASE_USER", "professores_ia"),
        "PASSWORD": os.environ.get("DATABASE_PASSWORD", ""),
        "HOST": os.environ.get("DATABASE_HOST", "localhost"),
        "PORT": os.environ.get("DATABASE_PORT", "5432"),
    }
}

AUTH_USER_MODEL = "accounts.User"  # antes da primeira migration — ver architecture-web.md §4.2

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

USE_TZ = True
TIME_ZONE = "America/Maceio"  # apenas renderização; banco em UTC
LANGUAGE_CODE = "pt-br"
USE_I18N = True

STATIC_URL = "static/"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# O painel lê o nome do CSV exportado; sem isto o navegador esconde o cabeçalho
# em requisição de outra origem.
CORS_EXPOSE_HEADERS = ["Content-Disposition"]

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_PAGINATION_CLASS": "core.pagination.DefaultPagination",
    "PAGE_SIZE": 20,
    "EXCEPTION_HANDLER": "core.exception_handler.handler",
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_THROTTLE_RATES": {
        "lesson_plan_generation": "20/day",
        "password_reset": "5/hour",
    },
}

SPECTACULAR_SETTINGS = {
    "TITLE": "Professores IA API",
    "DESCRIPTION": "API do backend de professores-ia-web.",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
    # Dois campos `kind` (mídia e notificação) fariam o spectacular trocar o nome do enum
    # por um hash, e o `types.gen.ts` dos clientes já publicados quebraria.
    # O primeiro é o padrão do spectacular; listar hooks substitui a lista inteira.
    "POSTPROCESSING_HOOKS": [
        "drf_spectacular.hooks.postprocess_schema_enums",
        "core.schema.add_error_responses",
    ],
    "ENUM_NAME_OVERRIDES": {
        "KindEnum": "wellbeing.models.MediaKind",
        "NotificationKindEnum": "notifications.models.NotificationKind",
    },
}

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=30),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=14),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
}

# E-mail — fronteira é o backend de e-mail do Django (architecture-web.md §4.2): trocar
# de provedor é trocar variável de ambiente, nunca código.
EMAIL_BACKEND = os.environ.get("EMAIL_BACKEND", "django.core.mail.backends.smtp.EmailBackend")
EMAIL_HOST = os.environ.get("EMAIL_HOST", "localhost")
EMAIL_PORT = int(os.environ.get("EMAIL_PORT", "587"))
EMAIL_HOST_USER = os.environ.get("EMAIL_HOST_USER", "")
EMAIL_HOST_PASSWORD = os.environ.get("EMAIL_HOST_PASSWORD", "")
EMAIL_USE_TLS = os.environ.get("EMAIL_USE_TLS", "true").lower() == "true"
EMAIL_TIMEOUT = 10
DEFAULT_FROM_EMAIL = os.environ.get("DEFAULT_FROM_EMAIL", "IARA <nao-responda@localhost>")

# Link do e-mail de definição de senha: a página web `/password/new/` deste backend, que
# abre em qualquer cliente de e-mail (link `iara://` não fica clicável no Gmail).
# `{uid}` e `{token}` são preenchidos pelo backend; em produção, o host vem do ambiente.
PASSWORD_RESET_URL = os.environ.get(
    "PASSWORD_RESET_URL", "http://localhost:8000/password/new/?uid={uid}&token={token}"
)
# Vale para recuperação e para o convite do professor recém-criado.
PASSWORD_RESET_TIMEOUT = int(os.environ.get("PASSWORD_RESET_TIMEOUT", str(60 * 60 * 24 * 3)))

# Celery
REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379/0")

# Criptografa a chave de API dos provedores de IA guardados no banco (ai_providers).
# Ausente, o Django sobe e só o uso de um provedor do banco falha.
AI_ENCRYPTION_KEY = os.environ.get("AI_ENCRYPTION_KEY", "")
CELERY_BROKER_URL = REDIS_URL
CELERY_RESULT_BACKEND = REDIS_URL
CELERY_BROKER_CONNECTION_RETRY_ON_STARTUP = True
CELERY_ACCEPT_CONTENT = ["json"]
CELERY_TASK_SERIALIZER = "json"
CELERY_RESULT_SERIALIZER = "json"
CELERY_TIMEZONE = TIME_ZONE

CELERY_TASK_ROUTES = {
    "lesson_plans.tasks.*": {"queue": "llm"},
    "notifications.tasks.*": {"queue": "default"},
    "accounts.tasks.*": {"queue": "default"},
}

CELERY_BEAT_SCHEDULE = {
    "scan-upcoming-activities": {
        "task": "notifications.tasks.scan_upcoming_activities_task",
        "schedule": crontab(minute="*/5"),
    },
    "fail-stale-generations": {
        "task": "lesson_plans.tasks.fail_stale_generations_task",
        "schedule": crontab(minute="*/5"),
    },
}

# Teto de cada tentativa de geração. O timeout por requisição do provedor não basta:
# o SDK repete sozinho, então uma tentativa pode somar vários timeouts.
LESSON_PLAN_GENERATION_TIME_LIMIT = int(os.environ.get("LESSON_PLAN_GENERATION_TIME_LIMIT", "120"))
# Plano em PROCESSING sem atualização há mais que isto teve o worker morto no meio
# da geração. Fica bem acima do teto acima para nunca pegar geração em andamento.
LESSON_PLAN_STALE_AFTER_MINUTES = int(os.environ.get("LESSON_PLAN_STALE_AFTER_MINUTES", "10"))

# Sem isto o Python descarta o INFO no processo web, e a geração fica invisível.
# `propagate=False`: no worker, o root é do Celery e repetiria cada linha.
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "plain": {"format": "[%(asctime)s] %(levelname)s %(name)s: %(message)s"},
    },
    "handlers": {
        "console": {"class": "logging.StreamHandler", "formatter": "plain"},
    },
    "loggers": {
        "lesson_plans": {"handlers": ["console"], "level": "INFO", "propagate": False},
        "ia": {"handlers": ["console"], "level": "INFO", "propagate": False},
    },
}
