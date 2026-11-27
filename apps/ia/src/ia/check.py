"""`python -m ia.check` — testa a conexão com o provedor configurado nas variáveis `LLM_*`.

Serve para depurar URL, chave e modelo fora do Django e do Celery.
"""

import sys

from .client import check_connection
from .config import settings_from_env
from .exceptions import LLMPermanentError, LLMTemporaryError


def main() -> int:
    try:
        settings = settings_from_env()
        result = check_connection(settings)
    except (LLMPermanentError, LLMTemporaryError) as exc:
        print(f"Falha: {exc}", file=sys.stderr)
        return 1
    print(
        f"Conexão OK — modelo {result.model}, {result.latency_ms} ms, "
        f"{result.input_tokens} tokens de entrada e {result.output_tokens} de saída."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
