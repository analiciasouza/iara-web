import os

from .base import *  # noqa: F403

DEBUG = True

ALLOWED_HOSTS = ["localhost", "127.0.0.1", "192.168.0.144", "192.168.0.141"]

CORS_ALLOWED_ORIGINS = ["http://localhost:3000"]  # porta do Vite neste projeto

STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}

# E-mail sai no terminal do worker, sem provedor em dev.
EMAIL_BACKEND = os.environ.get("EMAIL_BACKEND", "django.core.mail.backends.console.EmailBackend")

MEDIA_URL = "media/"
MEDIA_ROOT = BASE_DIR / "media"  # noqa: F405
