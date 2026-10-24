"""Testes de `python -m ia.check` — mock na fronteira de rede (`ia.client.check_connection`)."""

import runpy
import sys

import pytest

from ia import check, client
from ia.exceptions import LLMTemporaryError
from ia.schemas import ConnectionCheck


def _fake_check(settings):
    return ConnectionCheck(model="gpt-4o-mini", latency_ms=321, input_tokens=9, output_tokens=1)


def test_prints_result_and_returns_zero(monkeypatch, capsys):
    monkeypatch.setattr(check, "check_connection", _fake_check)

    assert check.main() == 0

    out = capsys.readouterr().out
    assert "gpt-4o-mini" in out
    assert "321 ms" in out


def test_missing_configuration_returns_one_without_calling_provider(monkeypatch, capsys):
    monkeypatch.delenv("LLM_API_KEY")
    monkeypatch.setattr(check, "check_connection", pytest.fail)

    assert check.main() == 1

    assert "LLM_API_KEY" in capsys.readouterr().err


def test_provider_error_returns_one(monkeypatch, capsys):
    def raise_temporary(settings):
        raise LLMTemporaryError("timeout")

    monkeypatch.setattr(check, "check_connection", raise_temporary)

    assert check.main() == 1

    assert "timeout" in capsys.readouterr().err


def test_runs_as_module(monkeypatch):
    # `runpy` reexecuta o módulo, que lê `check_connection` de `ia.client` na hora;
    # tirá-lo de `sys.modules` evita o aviso de módulo já importado
    monkeypatch.setattr(client, "check_connection", _fake_check)
    monkeypatch.delitem(sys.modules, "ia.check")

    with pytest.raises(SystemExit) as info:
        runpy.run_module("ia.check", run_name="__main__")

    assert info.value.code == 0
