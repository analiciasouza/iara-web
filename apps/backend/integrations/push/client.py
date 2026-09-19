"""Cliente da Expo Push API — única fronteira de rede com o provedor de push.

Nenhum outro domínio importa HTTP/SDK de push diretamente (architecture-web.md §3.3,
regra 3; CLAUDE.md regra 2). `notifications` importa só a superfície pública deste
pacote (`integrations.push`), nunca este submódulo.
"""

from dataclasses import dataclass

import httpx

EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send"

# Motivo de rejeição que precisa ser distinguível dos demais: o token não existe
# mais do lado do Expo, então o dispositivo correspondente deve ser desativado.
DEVICE_NOT_REGISTERED = "DeviceNotRegistered"

_TRANSPORT_ERROR = "TransportError"


@dataclass(frozen=True)
class PushMessage:
    token: str
    title: str
    body: str
    data: dict | None = None


@dataclass(frozen=True)
class PushResult:
    token: str
    accepted: bool
    error: str | None = None  # ex.: "DeviceNotRegistered" quando `accepted=False`


def send_push_messages(messages: list[PushMessage]) -> list[PushResult]:
    """Envia um lote de mensagens à Expo Push API e devolve o resultado por token.

    Qualquer falha de transporte (timeout, DNS, 5xx, corpo inesperado) marca o lote
    inteiro como não aceito em vez de levantar exceção — quem chama
    (`notifications.services.send_reminder`) decide o que fazer com uma rejeição sem
    precisar tratar exceção de rede nesta fronteira.
    """
    if not messages:
        return []

    payload = [_build_payload_item(message) for message in messages]

    try:
        response = httpx.post(EXPO_PUSH_URL, json=payload, timeout=10.0)
        response.raise_for_status()
        body = response.json()
        tickets = body["data"]
    except (httpx.HTTPError, KeyError, ValueError):
        return [
            PushResult(token=message.token, accepted=False, error=_TRANSPORT_ERROR)
            for message in messages
        ]

    return [
        _build_result(message, ticket)
        for message, ticket in zip(messages, tickets, strict=False)
    ]


def _build_payload_item(message: PushMessage) -> dict:
    item = {"to": message.token, "title": message.title, "body": message.body}
    if message.data:
        item["data"] = message.data
    return item


def _build_result(message: PushMessage, ticket: dict) -> PushResult:
    if ticket.get("status") == "ok":
        return PushResult(token=message.token, accepted=True)
    error = (ticket.get("details") or {}).get("error") or ticket.get("message")
    return PushResult(token=message.token, accepted=False, error=error)
