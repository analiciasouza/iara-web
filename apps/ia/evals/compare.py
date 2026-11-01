"""Gera os contextos fixos com o prompt atual e grava as métricas em `results/`.

Chama o provedor de verdade, por isso fica fora de `src/` e da bateria de testes.

Com as variáveis `LLM_*`: `python apps/ia/evals/compare.py`.
Com o provedor ativo do painel, a partir de `apps/backend`:

    python manage.py shell -c "
    import runpy
    from ai_providers.services import get_active_settings
    runpy.run_path('../ia/evals/compare.py')['run'](get_active_settings())"
"""

import json
import time
from pathlib import Path

from ia import LLMPermanentError, LLMSettings, LLMTemporaryError, generate_lesson_plan
from ia import service as ia_service
from ia.config import settings_from_env
from ia.prompts import prompt_version

EVALS_DIR = Path(__file__).resolve().parent


def run(settings: LLMSettings) -> Path:
    contexts = json.loads((EVALS_DIR / "contexts.json").read_text(encoding="utf-8"))
    runs = [_generate(context, settings) for context in contexts]
    output = EVALS_DIR / "results" / f"{prompt_version}.json"
    output.parent.mkdir(exist_ok=True)
    report = {"prompt_version": prompt_version, "model": settings.model, "runs": runs}
    output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{output}: {_summary(runs)}")
    return output


def _generate(context: dict, settings: LLMSettings) -> dict:
    # conta as chamadas por fora: `GeneratedPlan` não diz se houve reparo
    calls = []
    complete_chat = ia_service.client.complete_chat

    def counting_complete_chat(messages, call_settings):
        calls.append(1)
        return complete_chat(messages, call_settings)

    ia_service.client.complete_chat = counting_complete_chat
    started_at = time.monotonic()
    try:
        plan = generate_lesson_plan(context, settings=settings)
    except (LLMPermanentError, LLMTemporaryError) as exc:
        return {"context": context, "calls": len(calls), "error": str(exc)}
    finally:
        ia_service.client.complete_chat = complete_chat

    steps_total = sum(step.duration_minutes for step in plan.content.steps)
    return {
        "context": context,
        "calls": len(calls),
        "latency_seconds": round(time.monotonic() - started_at, 2),
        "steps_total_minutes": steps_total,
        "duration_matches": steps_total == context["duration_minutes"],
        "input_tokens": plan.input_tokens,
        "output_tokens": plan.output_tokens,
        "cost": str(plan.cost),
        "content": plan.content.model_dump(),
    }


def _summary(runs: list[dict]) -> str:
    finished = [item for item in runs if "error" not in item]
    return (
        f"{len(finished)}/{len(runs)} concluídos, "
        f"{sum(item['calls'] == 1 for item in finished)} sem reparo, "
        f"{sum(item['duration_matches'] for item in finished)} com durações exatas"
    )


if __name__ == "__main__":
    run(settings_from_env())
