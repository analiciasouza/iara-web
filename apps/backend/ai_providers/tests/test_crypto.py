import pytest
from cryptography.fernet import Fernet
from django.apps import apps
from django.core.exceptions import ImproperlyConfigured

from ai_providers import crypto


def test_encrypt_and_decrypt_round_trip() -> None:
    token = crypto.encrypt("sk-segredo")

    assert token != "sk-segredo"
    assert "sk-segredo" not in token
    assert crypto.decrypt(token) == "sk-segredo"


def test_encrypt_without_key_raises_clear_error(settings) -> None:
    settings.AI_ENCRYPTION_KEY = ""

    with pytest.raises(crypto.EncryptionKeyError, match="AI_ENCRYPTION_KEY não configurada"):
        crypto.encrypt("sk-segredo")


def test_decrypt_with_another_key_raises_clear_error_without_the_secret(settings) -> None:
    token = crypto.encrypt("sk-segredo")
    settings.AI_ENCRYPTION_KEY = Fernet.generate_key().decode()

    with pytest.raises(crypto.EncryptionKeyError, match="mudou") as info:
        crypto.decrypt(token)

    assert "sk-segredo" not in str(info.value)
    assert info.value.__suppress_context__ is True


def test_validate_accepts_missing_key(settings) -> None:
    settings.AI_ENCRYPTION_KEY = ""

    crypto.validate_encryption_key()


def test_validate_accepts_well_formed_key() -> None:
    crypto.validate_encryption_key()


def test_validate_rejects_malformed_key(settings) -> None:
    settings.AI_ENCRYPTION_KEY = "isto-nao-e-uma-chave-fernet"

    with pytest.raises(ImproperlyConfigured, match="AI_ENCRYPTION_KEY inválida") as info:
        crypto.validate_encryption_key()

    assert "isto-nao-e-uma-chave-fernet" not in str(info.value)


def test_app_ready_validates_the_key(settings) -> None:
    settings.AI_ENCRYPTION_KEY = "malformada"

    with pytest.raises(ImproperlyConfigured):
        apps.get_app_config("ai_providers").ready()
