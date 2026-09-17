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
