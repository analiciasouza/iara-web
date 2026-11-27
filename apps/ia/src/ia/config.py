"""Configuração do provedor de LLM, recebida explicitamente de quem chama o pacote.

`apps/ia` não sabe de onde a configuração vem (banco, painel, `.env`): recebe um
`LLMSettings` pronto. `settings_from_env()` é o fallback para dev, testes e
`python -m ia.check` (`architecture-web.md` §8.3).
"""

import os
from decimal import Decimal
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, SecretStr, ValidationError, model_validator

from .exceptions import LLMPermanentError

DEFAULT_TIMEOUT_SECONDS = 60.0

_ENV_VARS = {"base_url": "LLM_BASE_URL", "api_key": "LLM_API_KEY", "model": "LLM_MODEL"}


class LLMSettings(BaseModel):
    """Provedor, modelo e chave de uma chamada. Imutável: uma geração não troca de provedor
    no meio do caminho.

    `api_key` é `SecretStr` para não aparecer em `repr`, log nem traceback.
    """

    model_config = ConfigDict(frozen=True)

    base_url: str = Field(min_length=1)
    api_key: SecretStr = Field(min_length=1)
    model: str = Field(min_length=1)
    json_mode: bool = True
    timeout_seconds: float = Field(default=DEFAULT_TIMEOUT_SECONDS, gt=0)
    price_input_per_million: Decimal | None = Field(default=None, ge=0)
    price_output_per_million: Decimal | None = Field(default=None, ge=0)

    @model_validator(mode="wrap")
    @classmethod
    def _as_permanent_error(cls, data: Any, handler):
        # o `ValidationError` do Pydantic carrega o valor recebido em cada campo — o que
        # pode incluir a chave. Só os nomes dos campos sobem, e sem encadear a exceção.
        try:
            return handler(data)
        except ValidationError as exc:
            fields = sorted({str(error["loc"][0]) for error in exc.errors() if error["loc"]})
            raise LLMPermanentError(
                f"Configuração do modelo de IA inválida ou incompleta: {', '.join(fields)}."
            ) from None


def settings_from_env() -> LLMSettings:
    """Monta o `LLMSettings` a partir de `LLM_BASE_URL`, `LLM_API_KEY` e `LLM_MODEL`."""
    values = {field: os.environ.get(var, "").strip() for field, var in _ENV_VARS.items()}
    missing = [_ENV_VARS[field] for field, value in values.items() if not value]
    if missing:
        raise LLMPermanentError(
            f"Nenhum modelo de IA configurado: faltam as variáveis {', '.join(missing)}."
        )
    return LLMSettings(**values)
