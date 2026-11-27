"""Garante que `ia.__all__` documenta exatamente os símbolos do §8.2 da arquitetura.

Python não impede `from ia.client import ...`: a fronteira contra submódulo interno
(`architecture-web.md` §8.5, `backend-engineering-guidelines.md`) é convenção de code
review, não uma restrição executável — não faz sentido fingir o contrário em runtime.
"""

import ia

EXPECTED_PUBLIC_SYMBOLS = {
    "generate_lesson_plan",
    "build_prompt",
    "list_models",
    "check_connection",
    "LLMSettings",
    "GeneratedPlan",
    "PlanContent",
    "LLMTemporaryError",
    "LLMPermanentError",
}


def test_dunder_all_matches_expected_symbols():
    assert set(ia.__all__) == EXPECTED_PUBLIC_SYMBOLS


def test_each_public_symbol_is_actually_importable():
    for name in EXPECTED_PUBLIC_SYMBOLS:
        assert hasattr(ia, name), f"ia.{name} deveria estar disponível"
