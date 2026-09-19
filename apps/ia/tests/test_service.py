"""Testes de `service.py` — mock só na fronteira (`ia.client.complete_chat`).

Nenhum destes testes bate em rede real: o cliente OpenAI nunca é instanciado aqui.
"""

import json

import pytest

from ia.exceptions import LLMPermanentError, LLMTemporaryError
from ia.schemas import GeneratedPlan
from ia.service import generate_lesson_plan

VALID_CONTENT = {
    "objectives": ["Compreender frações equivalentes"],
    "steps": [
        {"title": "Introdução", "duration_minutes": 10, "description": "Apresentar o tema."},
        {"title": "Prática", "duration_minutes": 30, "description": "Exercícios guiados."},
    ],
    "resources": ["Quadro", "Livro didático"],
    "assessment": "Exercícios em sala respondidos individualmente.",
}

INVALID_CONTENT = {"objectives": "isto deveria ser uma lista, não uma string"}


def test_generate_lesson_plan_valid_on_first_try(
    sample_context, raw_response_factory, patch_complete_chat
):
    raw = raw_response_factory(content=json.dumps(VALID_CONTENT))
    calls = []

    def fake_complete_chat(messages):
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
    assert result.prompt_version == "v1"
    assert len(calls) == 1, "não deveria tentar reparo quando a primeira resposta já é válida"


def test_generate_lesson_plan_repairs_successfully(
    sample_context, raw_response_factory, patch_complete_chat
):
    responses = [
        raw_response_factory(content=json.dumps(INVALID_CONTENT)),
        raw_response_factory(content=json.dumps(VALID_CONTENT)),
    ]
    calls = []

    def fake_complete_chat(messages):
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

    def fake_complete_chat(messages):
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

    def fake_complete_chat(messages):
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

    def fake_complete_chat(messages):
        return responses.pop(0)

    patch_complete_chat(fake_complete_chat)

    result = generate_lesson_plan(sample_context)

    assert result.content.assessment == VALID_CONTENT["assessment"]


def test_generate_lesson_plan_with_empty_choices_raises_permanent_error(
    sample_context, raw_response_factory, patch_complete_chat
):
    raw = raw_response_factory(content=json.dumps(VALID_CONTENT))
    raw["choices"] = []

    def fake_complete_chat(messages):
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

    def fake_complete_chat(messages):
        return responses.pop(0)

    patch_complete_chat(fake_complete_chat)

    result = generate_lesson_plan(sample_context)

    assert result.content.assessment == VALID_CONTENT["assessment"]
