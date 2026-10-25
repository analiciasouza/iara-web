import factory
from factory.django import DjangoModelFactory

from ai_providers import crypto
from ai_providers.models import AIProvider, ProviderType

PLAIN_API_KEY = "sk-factory-plain-key-1234"


class AIProviderFactory(DjangoModelFactory):
    class Meta:
        model = AIProvider

    name = factory.Sequence(lambda n: f"Provedor {n}")
    provider_type = ProviderType.OPENAI
    base_url = "https://api.openai.com/v1"
    model = "gpt-4o-mini"
    encrypted_api_key = factory.LazyFunction(lambda: crypto.encrypt(PLAIN_API_KEY))
    is_active = False
