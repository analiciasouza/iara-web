import pytest
from django.db import IntegrityError, transaction

from .factories import AIProviderFactory

pytestmark = pytest.mark.django_db


def test_str_shows_name_and_model() -> None:
    provider = AIProviderFactory(name="OpenAI produção", model="gpt-4o")

    assert str(provider) == "OpenAI produção (gpt-4o)"


def test_at_most_one_active_provider() -> None:
    AIProviderFactory(is_active=True)

    with pytest.raises(IntegrityError):
        with transaction.atomic():
            AIProviderFactory(is_active=True)


def test_many_inactive_providers_are_allowed() -> None:
    AIProviderFactory.create_batch(3, is_active=False)
