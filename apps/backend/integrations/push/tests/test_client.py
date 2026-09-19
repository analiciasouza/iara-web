"""Testes da fronteira `integrations.push.client`.

Único módulo do domínio onde mockar uma chamada de rede é apropriado — em qualquer
outro lugar do backend, mock de rede indicaria fronteira no lugar errado.
"""

import httpx

from integrations.push import client


class _FakeResponse:
    def __init__(self, *, status_code=200, json_data=None):
        self.status_code = status_code
        self._json_data = json_data or {}

    def raise_for_status(self):
        if self.status_code >= 400:
            raise httpx.HTTPStatusError("erro", request=None, response=self)

    def json(self):
        return self._json_data


def test_empty_message_list_returns_empty_result_without_network_call(monkeypatch) -> None:
    called = []
    monkeypatch.setattr(httpx, "post", lambda *a, **k: called.append(1))

    result = client.send_push_messages([])

    assert result == []
    assert called == []


def test_accepted_ticket_marks_result_as_accepted(monkeypatch) -> None:
    message = client.PushMessage(token="tok-1", title="Oi", body="Lembrete")
    monkeypatch.setattr(
        httpx,
        "post",
        lambda *a, **k: _FakeResponse(json_data={"data": [{"status": "ok"}]}),
    )

    result = client.send_push_messages([message])

    assert result == [client.PushResult(token="tok-1", accepted=True)]


def test_device_not_registered_is_distinguishable_from_other_errors(monkeypatch) -> None:
    message = client.PushMessage(token="tok-1", title="Oi", body="Lembrete")
    ticket = {
        "status": "error",
        "message": "not registered",
        "details": {"error": "DeviceNotRegistered"},
    }
    monkeypatch.setattr(
        httpx, "post", lambda *a, **k: _FakeResponse(json_data={"data": [ticket]})
    )

    result = client.send_push_messages([message])

    assert result == [
        client.PushResult(token="tok-1", accepted=False, error=client.DEVICE_NOT_REGISTERED)
    ]


def test_other_rejection_reason_is_kept_but_not_confused_with_device_not_registered(
    monkeypatch,
) -> None:
    message = client.PushMessage(token="tok-1", title="Oi", body="Lembrete")
    ticket = {"status": "error", "message": "MessageTooBig", "details": {}}
    monkeypatch.setattr(
        httpx, "post", lambda *a, **k: _FakeResponse(json_data={"data": [ticket]})
    )

    result = client.send_push_messages([message])

    assert result[0].accepted is False
    assert result[0].error != client.DEVICE_NOT_REGISTERED
    assert result[0].error == "MessageTooBig"


def test_transport_failure_rejects_whole_batch(monkeypatch) -> None:
    messages = [
        client.PushMessage(token="tok-1", title="Oi", body="Lembrete"),
        client.PushMessage(token="tok-2", title="Oi", body="Lembrete"),
    ]

    def raise_timeout(*args, **kwargs):
        raise httpx.TimeoutException("timeout")

    monkeypatch.setattr(httpx, "post", raise_timeout)

    result = client.send_push_messages(messages)

    assert all(not item.accepted for item in result)
    assert all(item.error == "TransportError" for item in result)


def test_data_is_included_in_payload_when_present(monkeypatch) -> None:
    captured = {}

    def fake_post(url, json, timeout):
        captured["payload"] = json
        return _FakeResponse(json_data={"data": [{"status": "ok"}]})

    monkeypatch.setattr(httpx, "post", fake_post)
    message = client.PushMessage(
        token="tok-1", title="Oi", body="Lembrete", data={"activity_id": "1"}
    )

    client.send_push_messages([message])

    assert captured["payload"][0]["data"] == {"activity_id": "1"}
