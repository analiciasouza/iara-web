"""Contrato de erro único da API — ver CLAUDE.md e architecture-web.md §5.

Todo erro devolvido pela API tem o formato:

    {"error": {"code": ..., "message": ..., "details": {...}}}
"""

from django.http import Http404
from rest_framework import exceptions as drf_exceptions
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

_CODE_BY_STATUS = {
    status.HTTP_400_BAD_REQUEST: "VALIDATION",
    status.HTTP_401_UNAUTHORIZED: "UNAUTHENTICATED",
    status.HTTP_403_FORBIDDEN: "FORBIDDEN",
    status.HTTP_404_NOT_FOUND: "NOT_FOUND",
    status.HTTP_429_TOO_MANY_REQUESTS: "RATE_LIMITED",
}

_DEFAULT_MESSAGES = {
    "VALIDATION": "Dados inválidos.",
    "UNAUTHENTICATED": "Autenticação necessária.",
    "FORBIDDEN": "Você não tem permissão para executar esta ação.",
    "NOT_FOUND": "Recurso não encontrado.",
    "RATE_LIMITED": "Muitas requisições. Tente novamente mais tarde.",
    "INTERNAL_ERROR": "Erro interno do servidor.",
}


def handler(exc: Exception, context: dict) -> Response | None:
    """Traduz qualquer exceção da view para o contrato de erro único da API."""
    if isinstance(exc, Http404):
        exc = drf_exceptions.NotFound()

    response = drf_exception_handler(exc, context)

    if response is None:
        # Exceção não mapeada pelo DRF (ex.: bug não tratado) — ainda assim
        # sai no formato único, nunca na página de debug padrão do Django.
        return Response(
            {
                "error": {
                    "code": "INTERNAL_ERROR",
                    "message": _DEFAULT_MESSAGES["INTERNAL_ERROR"],
                    "details": {},
                }
            },
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    code = _CODE_BY_STATUS.get(response.status_code, "INTERNAL_ERROR")
    message, details = _split_message_and_details(response.data, code)
    response.data = {"error": {"code": code, "message": message, "details": details}}
    return response


def _split_message_and_details(raw: dict | list, code: str) -> tuple[str, dict]:
    """`raw` é sempre `dict` ou `list` — é o que `drf_exception_handler` sempre produz."""
    default_message = _DEFAULT_MESSAGES[code]
    if isinstance(raw, list):
        return default_message, {"errors": raw}
    if set(raw.keys()) == {"detail"}:
        return str(raw["detail"]), {}
    return default_message, raw
