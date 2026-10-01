# Arquitetura web — `apps/ia` (§8)

Parte de [`architecture-web.md`](architecture-web.md), que traz o índice, o escopo e a convenção de idioma. A numeração das seções (§) é a do documento único original, para que as referências `architecture-web.md §N` continuem valendo.

## 8. O módulo de IA

**Pacote Python puro.** Não importa Django, não conhece models, não sabe o que é um `LessonPlan` do ORM. Recebe um contexto, devolve um objeto validado ou levanta exceção.

```
apps/ia/
├── pyproject.toml
├── src/ia/
│   ├── __init__.py        # superfície pública
│   ├── client.py          # cliente OpenAI-compatível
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

result = ia.generate_lesson_plan(context)
```

### 8.1 Fluxo interno

```mermaid
flowchart TB
    svc["backend: lesson_plans/services.py"] --> pub["ia.generate_lesson_plan(context)"]
    pub --> pr["prompts.py<br/><i>build messages + prompt_version</i>"]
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
from .exceptions import LLMPermanentError, LLMTemporaryError
from .schemas import GeneratedPlan, PlanContent
from .service import generate_lesson_plan

__all__ = [
    "generate_lesson_plan",
    "GeneratedPlan",
    "PlanContent",
    "LLMTemporaryError",
    "LLMPermanentError",
]
```

O backend importa **apenas** isso. Nada de `from openai import OpenAI` fora deste pacote.

### 8.3 Agnóstico de provedor

```python
# src/ia/client.py
from openai import OpenAI

client = OpenAI(base_url=settings.base_url, api_key=settings.api_key)
```

Qwen e OpenAI expõem o mesmo protocolo (`/v1/chat/completions`). Trocar de provedor é trocar variáveis de ambiente:

```bash
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4o-mini
# ou
LLM_BASE_URL=https://dashscope-intl.aliyuncs.com/compatible-mode/v1
LLM_MODEL=qwen-plus
```

**Este módulo lê a própria configuração do ambiente, não de `django.conf.settings`.** É o que o mantém importável e testável fora do Django.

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

**Validação sempre, independentemente do provedor.** OpenAI garante JSON Schema nativamente; Qwen varia. Validar dos dois lados custa nada se ficarmos com OpenAI e salva o projeto se formos de Qwen.

**Uma tentativa de reparo, e só uma:** reenviar a saída inválida pedindo correção. Se falhar de novo, `LLMPermanentError`. Loop de reparo sem limite é como se queima orçamento.

**Prompt versionado.** `prompt_version = "v3"` gravado em cada plano. Sem isso não há como correlacionar queda de qualidade com mudança de prompt — e vai haver mudança de prompt.

### 8.5 O que este módulo nunca faz

| Nunca | Por quê |
|---|---|
| `import django` | Quebra a possibilidade de rodar e testar isolado |
| Acessar banco | Quem persiste é o backend |
| Ser chamado por HTTP | É import, não serviço |
| Ser importado pelo `frontend` | É Python |

