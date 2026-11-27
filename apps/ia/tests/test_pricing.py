import logging
from decimal import Decimal

from ia.config import LLMSettings
from ia.pricing import estimate_cost


def test_estimate_cost_gpt_4o_mini():
    cost = estimate_cost(model="gpt-4o-mini", input_tokens=1_000_000, output_tokens=1_000_000)
    assert cost == Decimal("0.150000") + Decimal("0.600000")


def test_estimate_cost_qwen_plus():
    cost = estimate_cost(model="qwen-plus", input_tokens=500_000, output_tokens=250_000)
    expected = (Decimal("0.40") * 500_000 / Decimal("1_000_000")) + (
        Decimal("1.20") * 250_000 / Decimal("1_000_000")
    )
    assert cost == expected.quantize(Decimal("0.000001"))


def test_estimate_cost_unknown_model_defaults_to_zero():
    cost = estimate_cost(model="modelo-desconhecido", input_tokens=1000, output_tokens=1000)
    assert cost == Decimal("0")


def test_estimate_cost_matches_snapshot_name_by_prefix():
    # provedores devolvem o nome com data do snapshot — não pode zerar o custo
    snapshot = estimate_cost(
        model="gpt-4o-mini-2024-07-18", input_tokens=1_000_000, output_tokens=1_000_000
    )
    base = estimate_cost(model="gpt-4o-mini", input_tokens=1_000_000, output_tokens=1_000_000)
    assert snapshot == base


def test_estimate_cost_prefix_prefers_longest_match():
    # "gpt-4o-mini-…" casa com "gpt-4o" e "gpt-4o-mini" — o prefixo mais longo vence
    snapshot = estimate_cost(
        model="gpt-4o-mini-2024-07-18", input_tokens=1_000_000, output_tokens=0
    )
    assert snapshot == Decimal("0.150000")


def test_estimate_cost_snapshot_of_shorter_model_name():
    snapshot = estimate_cost(model="gpt-4o-2024-08-06", input_tokens=1_000_000, output_tokens=0)
    assert snapshot == Decimal("2.500000")


def _settings(**prices) -> LLMSettings:
    return LLMSettings(base_url="https://x.invalid/v1", api_key="sk-x", model="m", **prices)


def test_estimate_cost_prefers_settings_prices_over_table():
    settings = _settings(
        price_input_per_million=Decimal("1.00"), price_output_per_million=Decimal("2.00")
    )

    cost = estimate_cost(
        model="gpt-4o-mini", input_tokens=1_000_000, output_tokens=1_000_000, settings=settings
    )

    assert cost == Decimal("3.000000")


def test_estimate_cost_fills_missing_settings_price_from_table():
    settings = _settings(price_input_per_million=Decimal("1.00"))

    cost = estimate_cost(
        model="gpt-4o-mini", input_tokens=1_000_000, output_tokens=1_000_000, settings=settings
    )

    assert cost == Decimal("1.600000")


def test_estimate_cost_settings_without_prices_uses_table():
    cost = estimate_cost(
        model="qwen-plus", input_tokens=1_000_000, output_tokens=0, settings=_settings()
    )

    assert cost == Decimal("0.400000")


def test_estimate_cost_with_settings_prices_skips_unknown_model_warning(caplog):
    settings = _settings(
        price_input_per_million=Decimal("1"), price_output_per_million=Decimal("1")
    )

    estimate_cost(model="modelo-proprio", input_tokens=10, output_tokens=10, settings=settings)

    assert caplog.records == []


def test_estimate_cost_unknown_model_logs_warning(caplog):
    with caplog.at_level(logging.WARNING, logger="ia.pricing"):
        estimate_cost(model="modelo-desconhecido", input_tokens=1, output_tokens=1)

    assert "modelo-desconhecido" in caplog.text
