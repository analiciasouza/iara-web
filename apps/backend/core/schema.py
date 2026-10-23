"""Pós-processamento do schema OpenAPI (`SPECTACULAR_SETTINGS["POSTPROCESSING_HOOKS"]`)."""

from .exception_handler import ERROR_CODES

ERROR_COMPONENT = "Error"

_ERROR_SCHEMA = {
    "type": "object",
    "description": "Contrato de erro único da API (`core/exception_handler.py`).",
    "properties": {
        "error": {
            "type": "object",
            "properties": {
                "code": {"type": "string", "enum": list(ERROR_CODES)},
                "message": {"type": "string"},
                "details": {
                    "type": "object",
                    "description": (
                        "Em `VALIDATION`, a lista de mensagens de cada campo. "
                        "Nos demais códigos, normalmente vazio."
                    ),
                    "additionalProperties": {},
                },
            },
            "required": ["code", "message", "details"],
        },
    },
    "required": ["error"],
}

_HTTP_METHODS = {"get", "post", "put", "patch", "delete"}


def add_error_responses(result: dict, generator, request, public) -> dict:
    """Publica o envelope de erro e o declara como `default` em toda operação.

    `default` cobre todo status não listado (4xx e 5xx): o cliente gerado tipa o erro
    sem que cada view precise repetir as respostas de erro no `@extend_schema`.
    """
    result.setdefault("components", {}).setdefault("schemas", {})[ERROR_COMPONENT] = _ERROR_SCHEMA
    reference = {"$ref": f"#/components/schemas/{ERROR_COMPONENT}"}
    for path in result.get("paths", {}).values():
        for method, operation in path.items():
            if method not in _HTTP_METHODS:
                continue
            operation.setdefault("responses", {}).setdefault(
                "default",
                {"description": "Erro", "content": {"application/json": {"schema": reference}}},
            )
    return result
