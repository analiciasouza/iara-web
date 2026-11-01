"""Testes de `service.py` — mock só na fronteira (`ia.client.complete_chat`).

Nenhum destes testes bate em rede real: o cliente OpenAI nunca é instanciado aqui.
"""

import json
from decimal import Decimal

import pytest

from ia.exceptions import LLMPermanentError, LLMTemporaryError
from ia.schemas import GeneratedPlan
from ia.service import generate_lesson_plan

VALID_CONTENT = {
    "objectives": ["Compreender frações equivalentes"],
    "steps": [
        {"title": "Introdução", "duration_minutes": 10, "description": "Apresentar o tema."},
        {"title": "Prática", "duration_minutes": 40, "description": "Exercícios guiados."},
    ],
    "resources": ["Quadro", "Livro didático"],
    "assessment": "Exercícios em sala respondidos individualmente.",
}

INVALID_CONTENT = {"objectives": "isto deveria ser uma lista, não uma string"}

WRONG_DURATION_CONTENT = {
    **VALID_CONTENT,
    "steps": [{"title": "Aula", "duration_minutes": 45, "description": "Conteúdo."}],
}


def test_generate_lesson_plan_valid_on_first_try(
    sample_context, raw_response_factory, patch_complete_chat
):
    raw = raw_response_factory(content=json.dumps(VALID_CONTENT))
    calls = []

    def fake_complete_chat(messages, settings):
        calls.append(messages)
        return raw

    patch_complete_chat(fake_complete_chat)

    result = generate_lesson_plan(sample_context)

    assert isinstance(result, GeneratedPlan)
    assert result.content.assessment == VALID_CONTENT["assessment"]
    assert result.model == "gpt-4o-mini"
    assert result.input_tokens == 120
    assert result.output_tokens == 340
    assert result.cost > 0
    assert result.prompt_version == "v2"
    assert len(calls) == 1, "não deveria tentar reparo quando a primeira resposta já é válida"


def test_generate_lesson_plan_repairs_successfully(
    sample_context, raw_response_factory, patch_complete_chat
):
    responses = [
        raw_response_factory(content=json.dumps(INVALID_CONTENT)),
        raw_response_factory(content=json.dumps(VALID_CONTENT)),
    ]
    calls = []

    def fake_complete_chat(messages, settings):
        calls.append(messages)
        return responses.pop(0)

    patch_complete_chat(fake_complete_chat)

    result = generate_lesson_plan(sample_context)

    assert isinstance(result, GeneratedPlan)
    assert result.content.assessment == VALID_CONTENT["assessment"]
    assert len(calls) == 2, "deveria ter tentado reparo exatamente uma vez"


def test_generate_lesson_plan_repair_fails_raises_permanent_error(
    sample_context, raw_response_factory, patch_complete_chat
):
    responses = [
        raw_response_factory(content=json.dumps(INVALID_CONTENT)),
        raw_response_factory(content=json.dumps(INVALID_CONTENT)),
    ]
    calls = []

    def fake_complete_chat(messages, settings):
        calls.append(messages)
        return responses.pop(0)

    patch_complete_chat(fake_complete_chat)

    with pytest.raises(LLMPermanentError):
        generate_lesson_plan(sample_context)

    assert len(calls) == 2, "não deve tentar reparo mais de uma vez"


@pytest.mark.parametrize("error_message", ["429 rate limit", "503 service unavailable", "timeout"])
def test_generate_lesson_plan_propagates_temporary_error_without_repair(
    sample_context, patch_complete_chat, error_message
):
    calls = []

    def fake_complete_chat(messages, settings):
        calls.append(messages)
        raise LLMTemporaryError(error_message)

    patch_complete_chat(fake_complete_chat)

    with pytest.raises(LLMTemporaryError):
        generate_lesson_plan(sample_context)

    assert len(calls) == 1, "erro de transporte não deve disparar tentativa de reparo"


def test_generate_lesson_plan_with_null_content_triggers_repair(
    sample_context, raw_response_factory, patch_complete_chat
):
    # recusa do provedor vem como `content: null` — não pode vazar TypeError
    responses = [
        raw_response_factory(content=None),
        raw_response_factory(content=json.dumps(VALID_CONTENT)),
    ]

    def fake_complete_chat(messages, settings):
        return responses.pop(0)

    patch_complete_chat(fake_complete_chat)

    result = generate_lesson_plan(sample_context)

    assert result.content.assessment == VALID_CONTENT["assessment"]


def test_generate_lesson_plan_with_empty_choices_raises_permanent_error(
    sample_context, raw_response_factory, patch_complete_chat
):
    raw = raw_response_factory(content=json.dumps(VALID_CONTENT))
    raw["choices"] = []

    def fake_complete_chat(messages, settings):
        return raw

    patch_complete_chat(fake_complete_chat)

    with pytest.raises(LLMPermanentError, match="sem conteúdo de texto"):
        generate_lesson_plan(sample_context)


def test_generate_lesson_plan_with_malformed_json_triggers_repair(
    sample_context, raw_response_factory, patch_complete_chat
):
    responses = [
        raw_response_factory(content="isto não é um JSON válido"),
        raw_response_factory(content=json.dumps(VALID_CONTENT)),
    ]

    def fake_complete_chat(messages, settings):
        return responses.pop(0)

    patch_complete_chat(fake_complete_chat)

    result = generate_lesson_plan(sample_context)

    assert result.content.assessment == VALID_CONTENT["assessment"]


def test_generate_lesson_plan_uses_explicit_settings(
    sample_context, raw_response_factory, patch_complete_chat, llm_settings, monkeypatch
):
    # sem nenhuma variável `LLM_*`: o settings explícito basta
    for var in ("LLM_BASE_URL", "LLM_MODEL", "LLM_API_KEY"):
        monkeypatch.delenv(var)
    settings = llm_settings.model_copy(
        update={"price_input_per_million": Decimal("0"), "price_output_per_million": Decimal("0")}
    )
    received = []

    def fake_complete_chat(messages, settings):
        received.append(settings)
        return raw_response_factory(content=json.dumps(VALID_CONTENT))

    patch_complete_chat(fake_complete_chat)

    result = generate_lesson_plan(sample_context, settings=settings)

    assert received == [settings]
    assert result.cost == Decimal("0")


def test_generate_lesson_plan_without_settings_falls_back_to_env(
    sample_context, raw_response_factory, patch_complete_chat
):
    received = []

    def fake_complete_chat(messages, settings):
        received.append(settings)
        return raw_response_factory(content=json.dumps(VALID_CONTENT))

    patch_complete_chat(fake_complete_chat)

    generate_lesson_plan(sample_context)

    assert received[0].base_url == "https://example.invalid/v1"
    assert received[0].model == "gpt-4o-mini"


def test_generate_lesson_plan_repair_reuses_the_same_settings(
    sample_context, raw_response_factory, patch_complete_chat, llm_settings
):
    responses = [
        raw_response_factory(content=json.dumps(INVALID_CONTENT)),
        raw_response_factory(content=json.dumps(VALID_CONTENT)),
    ]
    received = []

    def fake_complete_chat(messages, settings):
        received.append(settings)
        return responses.pop(0)

    patch_complete_chat(fake_complete_chat)

    generate_lesson_plan(sample_context, settings=llm_settings)

    assert received == [llm_settings, llm_settings]


def test_generate_lesson_plan_without_any_configuration_raises_permanent_error(
    sample_context, patch_complete_chat, monkeypatch
):
    monkeypatch.delenv("LLM_API_KEY")
    patch_complete_chat(pytest.fail)

    with pytest.raises(LLMPermanentError, match="LLM_API_KEY"):
        generate_lesson_plan(sample_context)


def test_generate_lesson_plan_repairs_steps_that_do_not_sum_to_the_duration(
    sample_context, raw_response_factory, patch_complete_chat
):
    responses = [
        raw_response_factory(content=json.dumps(WRONG_DURATION_CONTENT)),
        raw_response_factory(content=json.dumps(VALID_CONTENT)),
    ]
    calls = []

    def fake_complete_chat(messages, settings):
        calls.append(messages)
        return responses.pop(0)

    patch_complete_chat(fake_complete_chat)

    result = generate_lesson_plan(sample_context)

    assert result.content.assessment == VALID_CONTENT["assessment"]
    assert "a soma das durações das etapas é 45 minutos" in calls[1][1]["content"]
    assert "exatamente 50" in calls[1][1]["content"]


def test_generate_lesson_plan_fails_when_repair_keeps_the_wrong_duration(
    sample_context, raw_response_factory, patch_complete_chat
):
    def fake_complete_chat(messages, settings):
        return raw_response_factory(content=json.dumps(WRONG_DURATION_CONTENT))

    patch_complete_chat(fake_complete_chat)

    with pytest.raises(LLMPermanentError, match="soma das durações"):
        generate_lesson_plan(sample_context)


def test_generate_lesson_plan_with_previous_content_uses_refinement_messages(
    sample_context, raw_response_factory, patch_complete_chat
):
    context = {
        **sample_context,
        "previous_content": VALID_CONTENT,
        "refinement_instructions": "Detalhe mais a prática.",
    }
    calls = []

    def fake_complete_chat(messages, settings):
        calls.append(messages)
        return raw_response_factory(content=json.dumps(VALID_CONTENT))

    patch_complete_chat(fake_complete_chat)

    generate_lesson_plan(context)

    assert len(calls) == 1
    assert "Refinamento:" in calls[0][0]["content"]
    assert "Detalhe mais a prática." in calls[0][1]["content"]
