import pytest
from cryptography.fernet import Fernet


@pytest.fixture(autouse=True)
def encryption_key(settings) -> str:
    """Toda chave de teste é gerada na hora — nada de chave fixa commitada."""
    settings.AI_ENCRYPTION_KEY = Fernet.generate_key().decode()
    return settings.AI_ENCRYPTION_KEY
