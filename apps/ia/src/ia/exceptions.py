"""Exceções de domínio do pacote — nunca deixar `Exception` genérica escapar para o backend.

A distinção entre as duas classes é o que permite ao Celery decidir entre repetir
a task (`LLMTemporaryError`) ou marcar o plano como `FAILED` de uma vez
(`LLMPermanentError`) — ver `architecture-web.md` §4.3 e §8.1.
"""


class LLMTemporaryError(Exception):
    """Erro de transporte: rate limit (429), indisponibilidade (503) ou timeout.

    Sempre digno de nova tentativa — o Celery deve repetir a task.
    """


class LLMPermanentError(Exception):
    """Erro que uma nova tentativa não resolve: chave inválida ou schema irreparável
    mesmo após a única tentativa de reparo.
    """
