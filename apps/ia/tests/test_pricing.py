from decimal import Decimal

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
