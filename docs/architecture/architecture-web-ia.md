# Arquitetura web — `apps/ia` (§8)

Parte de [`architecture-web.md`](architecture-web.md), que traz o índice, o escopo e a convenção de idioma. A numeração das seções (§) é a do documento único original, para que as referências `architecture-web.md §N` continuem valendo.

## 8. O módulo de IA

**Pacote Python puro.** Não importa Django, não conhece models, não sabe o que é um `LessonPlan` do ORM. Recebe um contexto, devolve um objeto validado ou levanta exceção.

```
apps/ia/
├── pyproject.toml
├── src/ia/
│   ├── __init__.py        # superfície pública
│   ├── config.py          # LLMSettings + fallback para as variáveis LLM_*
│   ├── client.py          # cliente OpenAI-compatível — única fronteira de rede
│   ├── check.py           # python -m ia.check
│   ├── prompts.py         # templates versionados
│   ├── schemas.py         # modelos Pydantic
│   ├── service.py         # orquestra prompt → client → validação → reparo
│   ├── pricing.py         # tabela de custo por modelo
│   └── exceptions.py
└── tests/
```

**Instalação em modo editável**, para o backend importar sem gambiarra de `sys.path`:

```bash
pip install -e apps/ia
```

```python
# uso no backend
import ia

result = ia.generate_lesson_plan(context)                     # configuração do ambiente
result = ia.generate_lesson_plan(context, settings=settings)  # configuração explícita
```

### 8.1 Fluxo interno

```mermaid
flowchart TB
    svc["backend: lesson_plans/services.py"] --> pub["ia.generate_lesson_plan(context, settings)"]
    pub --> cfg["config.py<br/><i>LLMSettings or LLM_* env fallback</i>"]
    cfg -->|"missing · invalid"| err
    cfg --> pr["prompts.py<br/><i>build messages + prompt_version</i>"]
    pr --> cl["client.py<br/><i>POST /v1/chat/completions</i>"]
    cl --> api["provider<br/><i>Qwen or OpenAI</i>"]
    api --> val["schemas.py<br/><i>Pydantic validation</i>"]
    val -->|"valid"| ok(["GeneratedPlan"])
    val -->|"invalid"| rep["single repair attempt"]
    rep -->|"failed"| err(["LLMPermanentError"])
    cl -->|"429 · 503 · timeout"| tmp(["LLMTemporaryError"])

    classDef b fill:#fff4e6,stroke:#d97706,color:#7c2d12
    class api b
```

### 8.2 Superfície pública

```python
# src/ia/__init__.py
from .client import check_connection, list_models
from .config import LLMSettings
from .exceptions import LLMPermanentError, LLMTemporaryError
from .prompts import build_messages as build_prompt
from .schemas import GeneratedPlan, PlanContent
from .service import generate_lesson_plan

__all__ = [
    "generate_lesson_plan",
    "build_prompt",
    "list_models",
    "check_connection",
    "LLMSettings",
    "GeneratedPlan",
    "PlanContent",
    "LLMTemporaryError",
    "LLMPermanentError",
]
```

| Função | O que faz |
|---|---|
| `generate_lesson_plan(context, settings=None)` | Contexto do professor → `GeneratedPlan` validado. Sem `settings`, usa o ambiente |
| `build_prompt(context)` | Mensagens que `generate_lesson_plan` enviaria para o contexto. O backend grava em `prompt_sent` (§4.3) |
| `list_models(settings)` | IDs de `GET /v1/models` do provedor, em ordem alfabética |
| `check_connection(settings)` | Pedido mínimo ao provedor. Devolve modelo, latência (ms) e tokens |

`generate_lesson_plan`, `list_models` e `check_connection` traduzem o erro do SDK para `LLMTemporaryError` (429, 5xx, timeout, falha de conexão) ou `LLMPermanentError` (chave recusada, outro erro de status, configuração ausente ou inválida).

O backend importa **apenas** isso. Nada de `from openai import OpenAI` fora deste pacote.

### 8.3 Configuração vinda de quem chama

O pacote não sabe de onde a configuração vem. Quem chama passa um `LLMSettings` pronto (Pydantic, imutável):

| Campo | Padrão | Observação |
|---|---|---|
| `base_url`, `api_key`, `model` | — | Obrigatórios. `api_key` é `SecretStr` e não aparece em `repr` |
| `json_mode` | `True` | Desligado, o `response_format` não é enviado. Nem todo provedor compatível o aceita |
| `timeout_seconds` | `60` | Repassado ao cliente OpenAI |
| `price_input_per_million`, `price_output_per_million` | `None` | USD por milhão de tokens. Cada um vence a tabela de `pricing.py`. O que faltar vem da tabela |

```python
# src/ia/client.py
client = OpenAI(
    base_url=settings.base_url,
    api_key=settings.api_key.get_secret_value(),
    timeout=settings.timeout_seconds,
)
```

**Fallback para o ambiente.** Sem `settings`, `settings_from_env()` lê `LLM_BASE_URL`, `LLM_API_KEY` e `LLM_MODEL`. É o caminho de dev, testes e `python -m ia.check`, e o que o `lesson_plans` usa quando não há provedor ativo no banco (`architecture-web.md` §4.8). Trocar de provedor por esse caminho é trocar variáveis de ambiente:

```bash
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4o-mini
# ou
LLM_BASE_URL=https://dashscope-intl.aliyuncs.com/compatible-mode/v1
LLM_MODEL=qwen-plus
```

**Configuração ausente ou inválida vira `LLMPermanentError`**, com mensagem em pt-BR que diz o que falta ("Nenhum modelo de IA configurado: faltam as variáveis LLM_API_KEY."). Com isso, `run_generation` marca o plano como `FAILED` em vez de deixá-lo preso em `PROCESSING`.

**A chave nunca sai do pacote.** Ela não entra em mensagem de erro nem em log. Chave recusada (401) tem mensagem fixa, porque o provedor costuma ecoar parte dela. Nas demais, a chave é trocada por `***`. As exceções sobem sem encadear a original do SDK (`from None`), para que a mensagem crua não vá parar no traceback.

**Modelo fora da tabela de preços** gera `logging.warning` e custo zero, a menos que o `LLMSettings` traga o preço.

**`python -m ia.check`** roda `check_connection` com a configuração do ambiente. Serve para depurar URL, chave e modelo fora do Django e do Celery.

**Este módulo nunca lê `django.conf.settings`.** É o que o mantém importável e testável fora do Django.

### 8.4 Validação e reparo

```python
# src/ia/schemas.py
class PlanStep(BaseModel):
    title: str
    duration_minutes: int
    description: str

class PlanContent(BaseModel):
    objectives: list[str]
    steps: list[PlanStep]
    resources: list[str]
    assessment: str

class GeneratedPlan(BaseModel):
    content: PlanContent
    raw: dict
    model: str
    input_tokens: int
    output_tokens: int
    cost: Decimal
```

**Validação sempre, independentemente do provedor e do `json_mode`.** OpenAI garante JSON Schema nativamente; Qwen varia. Com `json_mode` desligado, o formato depende só do prompt e desta validação. Validar dos dois lados custa nada se ficarmos com OpenAI e salva o projeto se formos de Qwen.

**Uma tentativa de reparo, e só uma:** reenviar a saída inválida pedindo correção. Se falhar de novo, `LLMPermanentError`. Loop de reparo sem limite é como se queima orçamento.

**Prompt versionado.** `prompt_version` (hoje `"v1"`) é gravado em cada plano concluído. Sem isso não há como correlacionar queda de qualidade com mudança de prompt — e vai haver mudança de prompt.

**Refinamento (implementado).** `generate_lesson_plan` continua sendo a entrada única. `previous_content` e `refinement_instructions`, opcionais no contexto, fazem `build_messages` delegar a `build_refinement_messages`: formulário, plano atual em JSON e pedido do professor, com a ordem de ajustar sem gerar do zero e manter o que não foi pedido. Sem os dois, o prompt é o da primeira geração. Quem decide o contexto é `lesson_plans/services.build_prompt` (§4.3).

**Prompt `v2` (planejado).**

- **Mensagens:** regras pedagógicas em texto no `system`, formato vindo de `PlanContent.model_json_schema()` e dados do professor em JSON no `user`, sempre tratados como dados, nunca como instruções.
- **Formato de `content`:** não muda, porque isso seria mudança de contrato.
- **Durações:** a soma de `steps[].duration_minutes` igual a `duration_minutes` passa a ser validada, e a divergência usa a tentativa de reparo.

### 8.5 O que este módulo nunca faz

| Nunca | Por quê |
|---|---|
| `import django` | Quebra a possibilidade de rodar e testar isolado |
| Acessar banco | Quem persiste é o backend |
| Ser chamado por HTTP | É import, não serviço |
| Ser importado pelo `frontend` | É Python |

