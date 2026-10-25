# Arquitetura web — backend: estrutura e camadas (§2–§3)

Parte de [`architecture-web.md`](architecture-web.md), que traz o índice, o escopo e a convenção de idioma. A numeração das seções (§) é a do documento único original, para que as referências `architecture-web.md §N` continuem valendo.

## 2. Estrutura

```
apps/backend/
├── config/                   # projeto Django: settings, urls, celery
│   ├── settings/
│   │   ├── base.py
│   │   ├── dev.py
│   │   └── prod.py
│   ├── urls.py
│   └── celery.py
├── accounts/                 # User, Institution, Membership, convite e recuperação de senha
├── lesson_plans/             # LessonPlan, orquestração da geração
├── schedule/                 # Lesson, Activity
├── wellbeing/                # categorias, módulos, mídia
├── notifications/            # PushDevice, varredura, envio
├── reports/                  # três números, sem models
├── ai_providers/             # AIProvider, chave criptografada, provedor ativo
├── integrations/
│   └── push/                 # fronteira com o Expo Push
├── core/                     # BaseModel, erros, paginação, permissões
├── requirements/
├── Procfile.dev
├── pytest.ini
├── .env.example
└── manage.py
```

**Organização por domínio, não por camada técnica.** Não existe `models/`, `views/`, `serializers/` na raiz. Cada domínio carrega todos os seus arquivos. Mudanças chegam por domínio ("mudou a regra de plano de aula"), não por camada — agrupar assim faz a mudança caber em uma pasta.

> A fronteira com o LLM fica em `apps/ia`, fora do backend. A fronteira com o Expo Push fica em `backend/integrations/push/`, porque é pequena e acoplada ao modelo `PushDevice`. E-mail não tem pasta própria: a fronteira é o backend de e-mail do Django (`EMAIL_BACKEND`), como o storage é a de mídia.

## 3. Camadas

### 3.1 O caminho de uma requisição

```mermaid
flowchart LR
    req(["HTTP<br/>/api/v1/..."]) --> url["config/urls.py"]
    url --> auth["JWTAuthentication"]
    auth --> perm["permissions.py<br/><i>can access?</i>"]
    perm --> view["views.py<br/><i>ViewSet</i>"]
    view --> ser["serializers.py<br/><i>validate input</i>"]
    ser --> svc["<b>services.py</b><br/>business logic"]
    svc --> mdl["models.py<br/>ORM"]
    mdl --> db[("PostgreSQL")]
    svc -.->|"if long-running"| tsk["tasks.py<br/>Celery"]
    view --> resp(["JSON Response"])

    classDef s fill:#ecfdf5,stroke:#059669,color:#064e3b
    class svc s
```

### 3.2 Responsabilidade por arquivo

| Arquivo | Faz | Nunca faz |
|---|---|---|
| `models.py` | Estrutura, invariantes, `Meta`, índices | Chamar serviço externo, disparar task |
| `serializers.py` | Validar entrada, formatar saída | Regra de negócio, gravar no banco |
| `views.py` | Roteamento, autorização, status HTTP | Regra de negócio, query complexa |
| `services.py` | **Toda** a regra de negócio, orquestração, transações | Conhecer `request`, `Response` ou HTTP |
| `tasks.py` | Entrypoint de Celery — recebe ID, chama service | Conter regra de negócio |
| `permissions.py` | Classes de permissão do domínio | Consultar outros domínios |
| `admin.py` | Registro no Django Admin — ferramenta interna | Ser tratado como entregável |
| `tests/` | Testes por camada | Bater em API externa |

### 3.3 As quatro regras não negociáveis

**1. Views finas.** A view valida, chama o service, devolve. É o que permite a mesma regra ser chamada por HTTP, por Celery, pelo Admin e por teste sem duplicação.

```python
# lesson_plans/views.py
class LessonPlanViewSet(viewsets.ModelViewSet):
    def create(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        lesson_plan = services.request_generation(
            teacher=request.user, **serializer.validated_data
        )
        return Response(LessonPlanSerializer(lesson_plan).data, status=202)
```

**2. `services.py` não conhece HTTP.** Recebe objetos de domínio, devolve objetos de domínio, levanta exceções de domínio. Nunca `request`, nunca `Response`, nunca `status.HTTP_*`.

**3. Serviço externo só atrás de uma fronteira.** LLM em `apps/ia`, push em `integrations/push/`. Nenhum domínio importa SDK de fornecedor.

**4. `transaction.on_commit` em todo enfileiramento.**

```python
# lesson_plans/services.py
def request_generation(*, teacher: User, **data) -> LessonPlan:
    lesson_plan = LessonPlan.objects.create(
        teacher=teacher, status=PlanStatus.PENDING, **data
    )
    transaction.on_commit(
        lambda: generate_lesson_plan_task.delay(str(lesson_plan.id))
    )
    return lesson_plan
```

Sem `on_commit`, o worker pode buscar o registro antes do commit e falhar com "não encontrado". É o bug número um de Django + Celery, e ele é intermitente — aparece sob carga e some no debug.

### 3.4 Dependências permitidas

```mermaid
flowchart LR
    acc["accounts"]
    pln["lesson_plans"]
    sch["schedule"]
    ntf["notifications"]
    wbg["wellbeing"]
    rep["reports"]
    core["core"]
    push["integrations/push"]
    ia["apps/ia"]

    pln --> acc
    sch --> acc
    sch --> pln
    ntf --> acc
    ntf --> sch
    ntf --> pln
    wbg --> acc
    rep --> acc
    rep --> pln
    rep --> sch

    acc --> core
    pln --> core
    sch --> core
    ntf --> core
    wbg --> core
    rep --> core

    pln --> ia
    ntf --> push

    classDef inf fill:#eff6ff,stroke:#2563eb,color:#1e3a8a
    class core,push,ia inf
```

- `core`, `integrations/push` e `apps/ia` **nunca** importam de um domínio.
- Sem ciclos. Código compartilhado por dois domínios desce para `core`.
- `notifications` conhece `schedule` e `lesson_plans`; o contrário não. O cronograma não sabe que push existe, e o plano de aula só avisa que terminou pelo sinal `generation_finished`.
- `reports` só lê. Não tem models próprios.
