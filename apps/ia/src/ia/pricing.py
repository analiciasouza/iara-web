"""Tabela de custo por modelo — preço em USD por 1 milhão de tokens.

É o fallback: quando o `LLMSettings` traz o próprio preço, ele vence a tabela.

Valores de tabela pública dos provedores candidatos (Qwen e OpenAI, pendência de
decisão registrada em `architecture-web.md` §18). Revisar quando o time decidir o
provedor final ou quando o provedor reajustar preço.
"""

import logging
from decimal import Decimal

from .config import LLMSettings

logger = logging.getLogger(__name__)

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
    logger.warning("Modelo %r fora da tabela de preços; custo estimado como zero.", model)
    return _UNKNOWN_MODEL_PRICING


def estimate_cost(
    *, model: str, input_tokens: int, output_tokens: int, settings: LLMSettings | None = None
) -> Decimal:
    """Calcula o custo estimado (USD) de uma geração.

    Cada preço informado no `settings` vence o da tabela; o que faltar vem da tabela.
    """
    input_price = settings.price_input_per_million if settings else None
    output_price = settings.price_output_per_million if settings else None
    if input_price is None or output_price is None:
        pricing = _pricing_for(model)
        input_price = pricing["input"] if input_price is None else input_price
        output_price = pricing["output"] if output_price is None else output_price
    input_cost = input_price * input_tokens / _TOKENS_PER_MILLION
    output_cost = output_price * output_tokens / _TOKENS_PER_MILLION
    return (input_cost + output_cost).quantize(Decimal("0.000001"))
