"""Testes de `prompts.py` — escolha entre geração do zero e refinamento."""

import ia
from ia.prompts import build_messages

PREVIOUS_CONTENT = {
    "objectives": ["Somar frações"],
    "steps": [{"title": "Aquecimento", "duration_minutes": 10, "description": "Revisão."}],
    "resources": ["Quadro"],
    "assessment": "Lista de exercícios.",
}


def test_first_generation_sends_only_the_teacher_input(sample_context):
    messages = build_messages(sample_context)

    user_prompt = messages[-1]["content"]
    assert sample_context["topic"] in user_prompt
    assert "Plano de aula atual" not in user_prompt


def test_refinement_sends_previous_plan_instructions_and_teacher_input(sample_context):
    context = {
        **sample_context,
        "previous_content": PREVIOUS_CONTENT,
        "refinement_instructions": "Detalhe mais a etapa de aquecimento.",
    }

    user_prompt = build_messages(context)[-1]["content"]

    assert "Plano de aula atual" in user_prompt
    assert "Somar frações" in user_prompt
    assert "Detalhe mais a etapa de aquecimento." in user_prompt
    assert sample_context["topic"] in user_prompt
    assert "sem gerar um plano novo do zero" in user_prompt


def test_previous_plan_without_instructions_falls_back_to_first_generation(sample_context):
    context = {**sample_context, "previous_content": PREVIOUS_CONTENT}

    assert "Plano de aula atual" not in build_messages(context)[-1]["content"]


def test_public_build_prompt_is_the_same_message_builder(sample_context):
    assert ia.build_prompt(sample_context) == build_messages(sample_context)
