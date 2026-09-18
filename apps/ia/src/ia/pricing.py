"""Tabela de custo por modelo — preço em USD por 1 milhão de tokens.

Valores de tabela pública dos provedores candidatos (Qwen e OpenAI, pendência de
decisão registrada em `architecture-web.md` §18). Revisar quando o time decidir o
provedor final ou quando o provedor reajustar preço.
"""

from decimal import Decimal

_TOKENS_PER_MILLION = Decimal("1_000_000")

PRICING_PER_MILLION_TOKENS: dict[str, dict[str, Decimal]] = {
    "gpt-4o-mini": {"input": Decimal("0.15"), "output": Decimal("0.60")},
    "gpt-4o": {"input": Decimal("2.50"), "output": Decimal("10.00")},
    "qwen-plus": {"input": Decimal("0.40"), "output": Decimal("1.20")},
}

# modelo desconhecido não deve derrubar a geração — custo zero e o `model_used`
# gravado no plano continua disponível para investigar depois.
_UNKNOWN_MODEL_PRICING = {"input": Decimal("0"), "output": Decimal("0")}


def _pricing_for(model: str) -> dict[str, Decimal]:
    # provedores devolvem o nome do snapshot com data (ex.: "gpt-4o-mini-2024-07-18");
    # casar por prefixo mais longo para não zerar o custo de toda geração real
    if model in PRICING_PER_MILLION_TOKENS:
        return PRICING_PER_MILLION_TOKENS[model]
    prefixes = [name for name in PRICING_PER_MILLION_TOKENS if model.startswith(name)]
    if prefixes:
        return PRICING_PER_MILLION_TOKENS[max(prefixes, key=len)]
    return _UNKNOWN_MODEL_PRICING


def estimate_cost(*, model: str, input_tokens: int, output_tokens: int) -> Decimal:
    """Calcula o custo estimado (USD) de uma geração a partir da tabela de preços."""
    pricing = _pricing_for(model)
    input_cost = pricing["input"] * input_tokens / _TOKENS_PER_MILLION
    output_cost = pricing["output"] * output_tokens / _TOKENS_PER_MILLION
    return (input_cost + output_cost).quantize(Decimal("0.000001"))
