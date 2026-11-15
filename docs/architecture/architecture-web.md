# Arquitetura — `professores-ia-web`

**Monorepo:** backend Django, módulo de IA e painel administrativo React.

| | |
|---|---|
| **Versão** | 2.0 |
| **Data** | 25 de agosto de 2026 |
| **Status** | Proposta para validação |

---

## 0. Escopo

Este documento descreve **o interior deste monorepo**: os três `apps/`, suas fronteiras, models, endpoints, camadas e convenções.

**O aplicativo mobile está em repositório próprio** e não é descrito aqui. Ele consome a mesma API. O único elo entre os dois é o schema OpenAPI publicado pelo backend.

### 0.1 Convenção de idioma

| O quê | Idioma |
|---|---|
| Pastas, apps, models, campos, funções, endpoints, componentes, branches | **Inglês** |
| Rótulos de diagrama | **Inglês** |
| Documentação e comentários | **Português** |
| **Texto exibido ao usuário** — labels de `TextChoices`, mensagens de erro da API, textos de tela | **Português** |

Identificador em inglês é o padrão do ecossistema — Django, DRF, React e as bibliotecas usadas são todas em inglês, e código bilíngue (`plano.created_at`) é pior que qualquer um dos dois puros. O que o usuário lê continua em português.

**Glossário do domínio** — tradução fixa, não se negocia por arquivo:

| Domínio | Código |
|---|---|
| Professor | `teacher` |
| Instituição | `institution` |
| Vínculo | `membership` |
| Plano de aula | `lesson_plan` / `LessonPlan` |
| Versão do plano | `lesson_plan_generation` / `LessonPlanGeneration` |
| Feedback do plano (aprovar, gerar de novo, detalhar) | `feedback` / `FeedbackAction` |
| Aula | `lesson` / `Lesson` |
| Atividade | `activity` / `Activity` |
| Cronograma | `schedule` |
| Bem-estar | `wellbeing` |
| Módulo de bem-estar | `wellbeing_module` / `WellbeingModule` |
| Dispositivo de push | `push_device` / `PushDevice` |
| Provedor de IA (modelo de IA no painel) | `ai_provider` / `AIProvider`, app `ai_providers` |

---

## 1. Estrutura do monorepo

```
professores-ia-web/
├── apps/
│   ├── backend/              # Django 5 + DRF  — a API e os workers
│   ├── ia/                   # pacote Python puro — fronteira com o LLM
│   └── frontend/             # React 19 + TanStack — painel administrativo
├── docs/
│   └── architecture/
├── .github/workflows/
├── CLAUDE.md
└── README.md
```

### 1.1 O que cada `app` é — e o que não é

| `app` | É | Não é |
|---|---|---|
| `backend` | Projeto Django. Roda como três processos: `web`, `worker`, `beat` | — |
| `ia` | **Pacote Python puro**, importado pelo backend. Sem Django, sem HTTP, sem processo próprio | **Não é um serviço.** Não sobe, não escuta porta, não tem deploy |
| `frontend` | SPA React consumindo `/api/v1/`. Build estático | **Não é um segundo backend** (ver §12.1) |

```mermaid
flowchart LR
    fe["apps/frontend<br/><i>React SPA</i>"] -->|"HTTPS · JSON · JWT"| be["apps/backend<br/><i>Django + DRF</i>"]
    mob["mobile app<br/><i>separate repo</i>"] -->|"HTTPS · JSON · JWT"| be
    be -->|"in-process import"| ia["apps/ia<br/><i>pure Python package</i>"]
    ia -->|"HTTPS"| llm["LLM provider"]
    be --> db[("PostgreSQL")]
    be --> rds[("Redis")]

    classDef p fill:#ecfdf5,stroke:#059669,color:#064e3b
    classDef c fill:#eef2ff,stroke:#4f46e5,color:#312e81
    classDef x fill:#fff4e6,stroke:#d97706,color:#7c2d12
    class be,ia p
    class fe,mob c
    class llm x
```

**A seta `backend → ia` é um `import`, não uma chamada de rede.** Isso é deliberado: o módulo dá a fronteira de código — trocar de provedor de LLM é contido, o teste mocka em um ponto só — sem pagar rede, deploy e observabilidade de um segundo serviço.

Se um dia precisar virar serviço, a fronteira já está no lugar certo. Hoje, não precisa.

---

## Mapa do documento

O documento foi dividido por tamanho (limite de 300 linhas por `.md`). A numeração das seções não mudou: para achar uma referência `architecture-web.md §N`, use a tabela abaixo.

| Seções | Parte | Arquivo |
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

## 4. Domínios

### 4.1 Modelo de dados

```mermaid
erDiagram
    INSTITUTION ||--o{ MEMBERSHIP : ""
    USER ||--o{ MEMBERSHIP : ""
    USER ||--o{ LESSON_PLAN : ""
    USER ||--o{ LESSON : ""
    USER ||--o{ ACTIVITY : ""
    USER ||--o{ PUSH_DEVICE : ""
    LESSON_PLAN |o--o{ LESSON : ""
    LESSON ||--o{ ACTIVITY : ""
    WELLBEING_CATEGORY ||--o{ WELLBEING_MODULE : ""
    WELLBEING_MODULE ||--o{ WELLBEING_MEDIA : ""

    USER {
        uuid id PK
        string email UK
        string name
        string role
        bool is_active
    }
    INSTITUTION {
        uuid id PK
        string name
        bool is_active
    }
    MEMBERSHIP {
        uuid id PK
        uuid user_id FK
        uuid institution_id FK
        bool is_active
    }
    LESSON_PLAN {
        uuid id PK
        uuid teacher_id FK
        string title
        string subject
        string status
        json content
        json raw_response
        string model_used
        int input_tokens
        int output_tokens
        decimal estimated_cost
    }
    LESSON {
        uuid id PK
        uuid teacher_id FK
        uuid lesson_plan_id FK
        datetime starts_at
        datetime ends_at
        bool is_canceled
    }
    ACTIVITY {
        uuid id PK
        uuid lesson_id FK
        uuid teacher_id FK
        datetime starts_at
        bool is_done
        int reminder_lead_minutes
        datetime remind_at
        datetime notified_at
    }
    PUSH_DEVICE {
        uuid id PK
        uuid user_id FK
        string expo_token UK
        string platform
        bool is_active
    }
    WELLBEING_CATEGORY {
        uuid id PK
        string name
        int position
    }
    WELLBEING_MODULE {
        uuid id PK
        uuid category_id FK
        string title
        bool is_published
    }
    WELLBEING_MEDIA {
        uuid id PK
        uuid module_id FK
        string kind
        string file
    }
```

### 4.2 `accounts`

```python
class Role(models.TextChoices):
    TEACHER = "TEACHER", "Professor"       # valor em inglês, label em português
    ADMIN = "ADMIN", "Administrador"


class User(AbstractBaseUser, PermissionsMixin):
    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    email = models.EmailField(unique=True)
    name = models.CharField(max_length=150)
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.TEACHER)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)
    photo = models.FileField(upload_to="accounts/photos/%Y/%m/", null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["name"]
    objects = UserManager()


class Institution(BaseModel):
    name = models.CharField(max_length=200)
    is_active = models.BooleanField(default=True)


class Membership(BaseModel):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="memberships")
    institution = models.ForeignKey(
        Institution, on_delete=models.PROTECT, related_name="memberships"
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user", "institution"], name="uniq_membership"
            ),
        ]
```

**Login por e-mail, sem `username`.** Professor não tem username natural, e pedir um cria fricção de cadastro. `USERNAME_FIELD = "email"` exige `AbstractBaseUser` + `UserManager` próprio — cerca de 30 linhas, escritas uma vez. Mudar depois de existirem dados exige migração de dados em produção.

**`on_delete=PROTECT` em `Institution`.** Apagar instituição com professores vinculados deve falhar, não cascatear.

**O que impede professor duplicado:**

```python
# accounts/services.py
def create_membership(*, email: str, name: str, institution: Institution) -> Membership:
    user, _ = _get_or_invite_teacher(email=email, name=name)
    membership, _ = Membership.objects.get_or_create(user=user, institution=institution)
    return membership

def _get_or_invite_teacher(*, email: str, name: str) -> tuple[User, bool]:
    user, created = User.objects.get_or_create(
        email=normalize_email(email),          # lower().strip()
        defaults={"name": name, "role": Role.TEACHER, "password": make_password(None)},
    )
    if created:
        _enqueue_password_email(user=user, kind=PASSWORD_EMAIL_INVITE)   # on_commit
    return user, created
```

`get_or_create` pelo e-mail **normalizado**. Sem `.lower().strip()`, `Joao@x.com` e `joao@x.com` viram duas contas e o `unique=True` não impede.

**Professor nasce sem senha.** `make_password(None)` grava um hash inutilizável: o login falha até o professor abrir o link do convite. `create_teacher` e `create_membership` passam pelo mesmo `_get_or_invite_teacher`, então só a criação da conta dispara o e-mail — vincular um professor que já existe não reenvia nada.

**Convite e recuperação são o mesmo fluxo** (`architecture-core.md` §5.3). `services.py` concentra a regra:

| Função | O que faz |
|---|---|
| `request_password_reset(email)` | Conta ativa → enfileira o e-mail `reset`. E-mail desconhecido ou conta inativa → nada, sem erro |
| `send_password_email(user_id, kind)` | Chamada pela task. Gera `uid` + `token` na hora do envio, renderiza `accounts/emails/password_{kind}.txt` e chama `send_mail` |
| `confirm_password_reset(uid, token, new_password)` | Confere o token, aplica `password_policy_errors`, grava a senha e põe na blacklist todo refresh token aberto |

**Erro temporário e permanente separados.** Em `send_password_email`, queda de conexão, timeout e resposta SMTP 4xx viram `PasswordEmailTemporaryError`, que a task `send_password_email_task` repete com backoff (3 tentativas). Recusa permanente (5xx, destinatário inválido, credencial errada) vai para o log e encerra: repetir não resolveria.

**Templates em `.txt` com `{% autoescape off %}`.** Sem isso, o `&` do link vira `&amp;` e o app recebe um `token` quebrado.

### 4.3 `lesson_plans`

```python
class PlanStatus(models.TextChoices):
    PENDING = "PENDING", "Pendente"
    PROCESSING = "PROCESSING", "Processando"
    COMPLETED = "COMPLETED", "Concluído"
    FAILED = "FAILED", "Erro"


class LessonPlan(BaseModel):
    teacher = models.ForeignKey(User, on_delete=models.CASCADE, related_name="lesson_plans")

    # entrada do professor
    title = models.CharField(max_length=200)
    subject = models.CharField(max_length=100)
    grade = models.CharField(max_length=50)
    topic = models.TextField()
    duration_minutes = models.PositiveIntegerField(default=50)
    notes = models.TextField(blank=True)

    # saída
    status = models.CharField(
        max_length=20, choices=PlanStatus.choices, default=PlanStatus.PENDING
    )
    content = models.JSONField(null=True, blank=True)
    error_message = models.TextField(blank=True)

    # metadados de geração
    raw_response = models.JSONField(null=True, blank=True)
    model_used = models.CharField(max_length=100, blank=True)
    prompt_version = models.CharField(max_length=50, blank=True)
    input_tokens = models.PositiveIntegerField(null=True, blank=True)
    output_tokens = models.PositiveIntegerField(null=True, blank=True)
    estimated_cost = models.DecimalField(
        max_digits=10, decimal_places=6, null=True, blank=True
    )
    generated_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        indexes = [models.Index(fields=["teacher", "-created_at"])]
        ordering = ["-created_at"]
```

**`content` como `JSONField`, não tabelas normalizadas.** A estrutura do plano é definida pelo prompt e vai mudar durante o projeto. Normalizar agora significa migration a cada ajuste de prompt. `JSONB` com validação Pydantic na fronteira (§8) dá garantia de forma sem schema rígido.

**O formato de `content` está no schema OpenAPI** (`PlanContent`, espelho de `ia.schemas.PlanContent` em `lesson_plans/serializers.py`), para os clientes gerarem o tipo. Mudar o prompt de forma que altere esse formato é mudança de contrato (`architecture-core.md` §7.4).

**`raw_response` separado de `content`.** `content` é o JSON validado; `raw_response` é o que o modelo devolveu. Quando a saída vier malformada, é `raw_response` que responde por quê.

```python
# lesson_plans/services.py
def run_generation(lesson_plan_id: str) -> None:
    lesson_plan = LessonPlan.objects.get(id=lesson_plan_id)
    lesson_plan.status = PlanStatus.PROCESSING
    lesson_plan.save(update_fields=["status", "updated_at"])
    try:
        result = ia.generate_lesson_plan(build_context(lesson_plan))
    except ia.LLMPermanentError as exc:
        lesson_plan.status = PlanStatus.FAILED
        lesson_plan.error_message = str(exc)
        lesson_plan.save()
        return
    lesson_plan.status = PlanStatus.COMPLETED
    lesson_plan.content = result.content.model_dump()
    lesson_plan.raw_response = result.raw
    lesson_plan.model_used = result.model
    lesson_plan.input_tokens = result.input_tokens
    lesson_plan.output_tokens = result.output_tokens
    lesson_plan.estimated_cost = result.cost
    lesson_plan.generated_at = timezone.now()
    lesson_plan.save()
```

```python
# lesson_plans/tasks.py — sem regra, só entrypoint
@shared_task(
    bind=True,
    autoretry_for=(ia.LLMTemporaryError,),
    retry_backoff=True,
    retry_kwargs={"max_retries": 3},
    soft_time_limit=settings.LESSON_PLAN_GENERATION_TIME_LIMIT,
    time_limit=settings.LESSON_PLAN_GENERATION_TIME_LIMIT + 30,
)
def generate_lesson_plan_task(self, lesson_plan_id: str) -> None:
    services.run_generation(lesson_plan_id)
```

`LLMTemporaryError` (429, 503, timeout) sobe e o Celery repete com backoff. `LLMPermanentError` (chave inválida, schema irreparável) é capturada e vira `FAILED`. **A distinção entre as duas é o que faz o retry funcionar** — sem ela, ou tudo repete três vezes à toa, ou nada repete.

**Toda geração termina em `COMPLETED` ou `FAILED`, nunca presa em `PROCESSING`** — é o que libera o "gerar novamente" (`POST /lesson-plans/{id}/retry/`, que reenvia os campos já salvos no plano). Três caminhos garantem isso:

- **Tentativas esgotadas:** o `on_failure` da task (`GenerationTask`) chama `services.fail_generation`, que grava `FAILED` com mensagem em pt-BR.
- **Timeout:** `soft_time_limit` (`LESSON_PLAN_GENERATION_TIME_LIMIT`, padrão 120 s) corta cada tentativa. O timeout por requisição do provedor não basta, porque o SDK repete sozinho. `SoftTimeLimitExceeded` não está em `autoretry_for`: vai direto para `FAILED`.
- **Worker morto no meio:** a varredura `fail_stale_generations_task` (beat, a cada 5 min) fecha em `FAILED` o plano em `PROCESSING` sem atualização há mais de `LESSON_PLAN_STALE_AFTER_MINUTES` (padrão 10). `PENDING` fica de fora: a mensagem ainda está na fila.

#### Feedback e versões do plano

Decisão 29 de `architecture-core.md` (substitui a 28); produto em [`prd-lesson-plan-feedback.md`](../prd-lesson-plan-feedback.md).

```python
class FeedbackAction(models.TextChoices):
    APPROVE = "APPROVE", "Aprovar"
    REJECT = "REJECT", "Gerar de novo"
    REFINE = "REFINE", "Detalhar"

class LessonPlanGeneration(BaseModel):  # related_name="generations" em LessonPlan
    lesson_plan, version                 # UniqueConstraint "unique_lesson_plan_version"
    source_generation                    # FK "self" opcional, SET_NULL: a versão que recebeu o feedback
    refinement_instructions              # até 1.000, só em REFINE
    prompt_sent                          # JSON com as mensagens enviadas à IA
    # mesma saída e metadados de LessonPlan: status, content, error_message, raw_response,
    # model_used, prompt_version, tokens, estimated_cost, generated_at
    feedback, feedback_at                # FeedbackAction, vazio até o professor responder

# novo campo em LessonPlan
approved_generation = models.ForeignKey("LessonPlanGeneration", null=True, on_delete=models.SET_NULL)
```

- **Versão no mesmo plano:** cada feedback fica ligado ao conteúdo e ao prompt que o receberam, sem criar outro `LessonPlan`. Apagar o plano apaga as versões (`CASCADE`).
- **Saída espelhada:** `status`, `content` e metadados de `LessonPlan` repetem a versão mais recente, para o contrato publicado não mudar. Nenhum `PlanStatus` novo: aguardando feedback é `COMPLETED` sem `approved_generation`. A migration `0003` criou a versão 1 de todo plano existente copiando a saída.
- **`services.submit_feedback`:** `transaction.atomic` com `select_for_update` no plano, então um duplo clique vê a versão nova ainda `PENDING` e é recusado. Aceita só a versão mais recente, `COMPLETED`, sem feedback e com o plano sem versão aprovada. `REJECT` e `REFINE` criam a versão seguinte e enfileiram a mesma task com `transaction.on_commit`; a task, com a assinatura de sempre (`lesson_plan_id`), processa a versão mais recente.
- **Limite:** `LESSON_PLAN_MAX_REGENERATIONS` (padrão 5) regenerações por plano além da versão 1. Aprovar não conta.
- **Prompt:** `services.build_prompt` decide o contexto e o pacote `ia` escreve o texto (§8.4). `REJECT` usa só o formulário; `REFINE` soma o `content` da versão que recebeu o feedback e o pedido. `prompt_sent` é gravado a cada execução.
- **Falha:** marca `FAILED` só a versão em andamento e o plano; as anteriores ficam intactas. `/retry/` repete a mesma versão, sem contar no limite.

### 4.4 `schedule`

```python
class Lesson(BaseModel):
    teacher = models.ForeignKey(User, on_delete=models.CASCADE, related_name="lessons")
    lesson_plan = models.ForeignKey(
        "lesson_plans.LessonPlan", null=True, blank=True, on_delete=models.SET_NULL
    )
    title = models.CharField(max_length=200)
    subject = models.CharField(max_length=100, blank=True)
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    location = models.CharField(max_length=200, blank=True)
    class_group = models.CharField(max_length=100, blank=True)  # turma; `location` é a sala
    is_canceled = models.BooleanField(default=False)

    class Meta:
        indexes = [models.Index(fields=["teacher", "starts_at"])]
        constraints = [
            models.CheckConstraint(
                check=Q(ends_at__gt=F("starts_at")), name="lesson_ends_after_start"
            ),
        ]


class Activity(BaseModel):
    lesson = models.ForeignKey(
        Lesson, null=True, blank=True, on_delete=models.CASCADE, related_name="activities"
    )
    teacher = models.ForeignKey(User, on_delete=models.CASCADE, related_name="activities")
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    starts_at = models.DateTimeField()
    is_done = models.BooleanField(default=False)
    reminder_enabled = models.BooleanField(default=True)  # desligado, a varredura pula
    reminder_lead_minutes = models.PositiveIntegerField(
        choices=ReminderLead.choices, default=ReminderLead.MINUTES_30
    )
    remind_at = models.DateTimeField(editable=False)  # starts_at - antecedência, recalculado no save()
    notified_at = models.DateTimeField(null=True, blank=True)
    external_event_id = models.CharField(max_length=255, null=True, blank=True)

    class Meta:
        indexes = [
            models.Index(fields=["remind_at", "notified_at"]),  # varredura de notificações
            models.Index(fields=["teacher", "starts_at"]),      # listagem do app
        ]
```

**`lesson_plan` com `SET_NULL`:** apagar um plano não pode apagar a aula que já aconteceu.

**`teacher` denormalizado em `Activity`,** apesar de alcançável via `lesson`. Atividade pode existir sem aula, e a varredura precisa do professor sem `JOIN` a cada linha.

**Índice `(remind_at, notified_at)` é obrigatório.** A varredura roda a cada 5 minutos; sem ele é full scan permanente.

**Antecedência do lembrete configurável por atividade.** `reminder_lead_minutes` aceita só os valores de `ReminderLead`: 30 min (padrão), 1 h, 1 dia, 3 dias e 7 dias. Os prazos longos atendem compromissos como o exame periódico ocupacional (NR-7), que o professor cadastra como atividade comum — sem tipo próprio, para não estruturar dado de saúde. `remind_at` é materializado em `Activity.save()`, para nenhum caminho de escrita deixá-lo defasado. `update_activity` zera `notified_at` quando `remind_at` muda: remarcar uma atividade já avisada rearma o lembrete.

**Sem recorrência no MVP.** O professor cria cada aula. Se entrar, é task que materializa N semanas — nunca cálculo sob demanda.

### 4.5 `wellbeing`

```python
class WellbeingCategory(BaseModel):
    name = models.CharField(max_length=100, unique=True)
    position = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)


class WellbeingModule(BaseModel):
    category = models.ForeignKey(
        WellbeingCategory, on_delete=models.PROTECT, related_name="modules"
    )
    title = models.CharField(max_length=200)
    summary = models.CharField(max_length=500, blank=True)
    body = models.TextField(blank=True)              # markdown
    is_published = models.BooleanField(default=False)
    position = models.PositiveIntegerField(default=0)


class MediaKind(models.TextChoices):
    IMAGE = "IMAGE", "Imagem"
    PDF = "PDF", "PDF"
    VIDEO = "VIDEO", "Vídeo"


class WellbeingMedia(BaseModel):
    module = models.ForeignKey(
        WellbeingModule, on_delete=models.CASCADE, related_name="media"
    )
    kind = models.CharField(max_length=20, choices=MediaKind.choices)
    file = models.FileField(upload_to="wellbeing/%Y/%m/")
    caption = models.CharField(max_length=300, blank=True)
    position = models.PositiveIntegerField(default=0)
    size_bytes = models.PositiveBigIntegerField(null=True, blank=True)
    page_count = models.PositiveIntegerField(null=True, blank=True)  # só PDF
```

**`is_published` separa rascunho de conteúdo visível.** O mobile só recebe `is_published=True`; o painel enxerga tudo. Do mesmo jeito, o professor só recebe categoria com `is_active=True` — e só módulo de categoria ativa: desativar a categoria tira do app ela e os módulos dela, sem excluir nada.

**`size_bytes` e `page_count` são calculados no upload** (`services.add_media`). As páginas do PDF vêm do `pypdf`, Python puro, sem dependência de sistema. PDF ilegível é gravado com `page_count` `null`, sem bloquear o upload. A duração de vídeo não é guardada: o app a lê do player, para não trazer `ffprobe` para o servidor. Sem esse campo, o admin edita conteúdo ao vivo na frente dos professores.

**Nunca montar URL de arquivo à mão.** Sempre `media.file.url` — é isso que permite trocar disco local por S3 sem tocar em código.

### 4.6 `notifications`

```python
class Platform(models.TextChoices):
    IOS = "IOS", "iOS"
    ANDROID = "ANDROID", "Android"


class PushDevice(BaseModel):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="push_devices")
    expo_token = models.CharField(max_length=255, unique=True)
    platform = models.CharField(max_length=20, choices=Platform.choices)
    is_active = models.BooleanField(default=True)

    class Meta:
        indexes = [models.Index(fields=["user", "is_active"])]
```

**`expo_token` é `unique` globalmente, não por usuário.** Um aparelho pertence a uma conta por vez. Se o professor A sai e o professor B entra no mesmo celular, o token migra — não duplica:

```python
def register_device(*, user: User, expo_token: str, platform: str) -> PushDevice:
    device, _ = PushDevice.objects.update_or_create(
        expo_token=expo_token,
        defaults={"user": user, "platform": platform, "is_active": True},
    )
    return device
```

Sem isso, o professor anterior continua recebendo as notificações do aparelho que não é mais dele.

```python
# notifications/services.py
def scan_upcoming_activities() -> int:
    now = timezone.now()
    activities = Activity.objects.filter(
        remind_at__lte=now,
        starts_at__gt=now,
        notified_at__isnull=True,
        is_done=False,
        reminder_enabled=True,
    ).select_related("teacher")

    sent = 0
    for activity in activities:
        if send_reminder(activity):
            with transaction.atomic():
                activity.notified_at = timezone.now()
                activity.save(update_fields=["notified_at", "updated_at"])
                Notification.objects.create(
                    user=activity.teacher,
                    kind=NotificationKind.ACTIVITY_REMINDER,
                    title=REMINDER_TITLE,
                    message=activity.title,
                )
            sent += 1
    return sent
```

**Sem janela fixa: `remind_at <= now` e `starts_at > now`.** Se o beat ou o worker atrasarem, a varredura seguinte envia o que ficou para trás, desde que a atividade não tenha começado. Atividade criada depois do seu `remind_at` é lembrada na varredura seguinte.

**`notified_at` só é gravado após envio aceito.** Falha temporária deixa o campo nulo e a próxima varredura tenta de novo. Isso é a idempotência inteira.

**O sino do app é a tabela `Notification`.** Cada item é gravado por quem gera o aviso, e o app só lê (`GET /notifications/`). Não há estado de lida.

```python
class NotificationKind(models.TextChoices):
    ACTIVITY_REMINDER = "ACTIVITY_REMINDER", "Lembrete de atividade"
    LESSON_PLAN_COMPLETED = "LESSON_PLAN_COMPLETED", "Plano de aula pronto"
    LESSON_PLAN_FAILED = "LESSON_PLAN_FAILED", "Plano de aula não gerado"

class Notification(BaseModel):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="notifications")
    kind = models.CharField(max_length=30, choices=NotificationKind.choices)
    title = models.CharField(max_length=200)
    message = models.CharField(max_length=500)

    class Meta:
        indexes = [models.Index(fields=["user", "-created_at"])]
```

Duas origens:

- **Lembrete de atividade:** gravado na varredura, na mesma transação de `notified_at`, só quando o push foi aceito. A mensagem é o título da atividade, igual ao corpo do push.
- **Fim da geração do plano:** `lesson_plans.run_generation` envia o sinal `generation_finished` (`lesson_plans/signals.py`) ao terminar em `COMPLETED` ou `FAILED`, e `notifications/receivers.py` grava o item. O sinal mantém a dependência num sentido só: `lesson_plans` não importa `notifications`. Esse aviso só vai para o sino, não gera push.

### 4.7 `reports`

Sem models. Endpoints de leitura: os três números do Dashboard, o resumo do dia do app e os dois relatórios da tela de Relatórios (decisão da usuária em 25/10/2026), com exportação em CSV e Excel.

```python
# reports/services.py
def summary() -> dict:
    total = LessonPlan.objects.count()
    completed = LessonPlan.objects.filter(status=PlanStatus.COMPLETED).count()
    return {
        "active_teachers": User.objects.filter(role=Role.TEACHER, is_active=True).count(),
        "lesson_plans_generated": total,
        "success_rate": round(completed / total * 100, 1) if total else 0.0,
    }
```

```python
# reports/services.py — "Atividade do dia" do Início do app
def daily_summary(*, teacher: User, starts_after, starts_before) -> dict:
    return {
        "lesson_plans": LessonPlan.objects.filter(teacher=teacher, created_at__gte=starts_after, created_at__lte=starts_before).count(),
        "lessons": Lesson.objects.filter(teacher=teacher, is_canceled=False, starts_at__gte=starts_after, starts_at__lte=starts_before).count(),
        "activities": Activity.objects.filter(teacher=teacher, starts_at__gte=starts_after, starts_at__lte=starts_before).count(),
    }
```

**O intervalo do dia vem do app**, como em `/schedule/lessons/`: o "hoje" é o do fuso do celular, não o `TIME_ZONE` do servidor. Planos contam em qualquer status; atividades, concluídas ou não.

**Relatórios da tela.** `lesson_plan_report` e `teacher_usage` recebem `start_date`/`end_date` (datas inclusivas no `TIME_ZONE` do servidor; o fim vira o início do dia seguinte, exclusivo) e `institution` (professor com vínculo; em duas instituições, conta nas duas). Uso por professor inclui quem não gerou plano; "último plano" é de todos os tempos. A exportação separa dado e formato: `lesson_plans_table`/`teacher_usage_table` devolvem uma `ReportTable` com valores crus, e `reports/exports.py` a escreve em CSV (`;`, vírgula decimal e BOM UTF-8, para o Excel em pt-BR abrir com acento e em colunas) ou XLSX (`openpyxl`; data e número como valor, cabeçalho fixo e filtro ligado). Nos dois, texto que começa com `=`, `+`, `-` ou `@` não vira fórmula — o tema é digitado pelo professor.

**Existe como domínio separado por disciplina de escopo.** Relatório novo é escopo novo: entra só com decisão registrada no PRD.

## 5. `core/`

```python
class BaseModel(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True
```

**Contrato de erro único** — chaves em inglês, mensagem em português porque é ela que chega ao usuário:

```json
{
  "error": {
    "code": "VALIDATION",
    "message": "Dados inválidos.",
    "details": {"title": ["Campo obrigatório."]}
  }
}
```

| `code` | HTTP | Quando |
|---|---|---|
| `VALIDATION` | 400 | Entrada inválida |
| `UNAUTHENTICATED` | 401 | Token ausente, inválido ou expirado |
| `FORBIDDEN` | 403 | Autenticado, mas sem direito |
| `NOT_FOUND` | 404 | Recurso inexistente ou de outro professor |
| `RATE_LIMITED` | 429 | Throttle de geração |
| `INTERNAL_ERROR` | 500 | Não tratado — vai para o Sentry |

**Recurso de outro professor devolve 404, não 403.** 403 confirma que o ID existe e vaza informação por enumeração.

**401 decide pelo `code`, nunca pelo `details`.** Todo 401 sai com `details` vazio, inclusive os do SimpleJWT, que trariam o motivo interno em inglês. Login com credencial errada responde "E-mail ou senha incorretos."; refresh ou access inválido, vencido ou revogado responde "Sessão inválida ou expirada. Entre novamente." (`core/exception_handler.py`).

**O envelope está no schema OpenAPI.** O hook `core.schema.add_error_responses` publica o componente `Error` e o declara como resposta `default` de toda operação, e os clientes gerados tipam o erro sem `@extend_schema` em cada view.

## 6. API

### 6.1 Superfície `/api/v1/`

| Método | Rota | Quem | O que |
|---|---|---|---|
| `POST` | `/auth/token/` | público | Login — devolve access + refresh |
| `POST` | `/auth/token/refresh/` | público | Rotaciona o par |
| `POST` | `/auth/logout/` | autenticado | Blacklist do refresh · exige `Authorization: Bearer` |
| `GET` `PATCH` | `/auth/me/` | autenticado | Perfil + vínculos. `PATCH` altera só `name` e `photo` |
| `POST` | `/auth/password/` | autenticado | Troca a própria senha (`current_password`, `new_password`) |
| `POST` | `/auth/password/reset/` | público | Pede ou reenvia o link de nova senha por e-mail · **sempre 204** |
| `POST` | `/auth/password/reset/confirm/` | público | Define a senha com `uid`, `token` e `new_password` do link |
| `GET` `POST` | `/teachers/` | admin | Listar, criar (sem senha — o professor recebe o convite por e-mail). Cada professor vem com `memberships` (vínculo e instituição) |
| `GET` `PATCH` | `/teachers/{id}/` | admin | Detalhar, editar, desativar |
| `GET` `POST` | `/institutions/` | admin | Listar, criar |
| `GET` `PATCH` `DELETE` | `/institutions/{id}/` | admin | Detalhar; editar `name` e `is_active` (desativar e reativar); excluir só sem professor vinculado, senão `VALIDATION` em `details.memberships` |
| `POST` | `/institutions/{id}/memberships/` | admin | Vincular professor por e-mail (e-mail novo cria a conta e envia o convite). Instituição inativa recusa com `VALIDATION` em `details.institution` |
| `GET` `POST` | `/lesson-plans/` | professor | Listar os seus (`?search=` no título, `?subject=` exata) · **`POST` → 202** |
| `GET` `DELETE` | `/lesson-plans/{id}/` | professor | Detalhar (polling), apagar |
| `POST` | `/lesson-plans/{id}/retry/` | professor | Reenfileira quando `status=FAILED` |
| `POST` | `/lesson-plans/{id}/feedback/` | professor | Aprovar, gerar de novo ou detalhar a versão mais recente · **`APPROVE` → 200, `REJECT`/`REFINE` → 202** |
| `GET` `POST` | `/schedule/lessons/` | professor | `?starts_after=&starts_before=` obrigatório, limites incluídos |
| `GET` `PATCH` `DELETE` | `/schedule/lessons/{id}/` | professor | — |
| `GET` `POST` | `/schedule/activities/` | professor | `?has_lesson=true\|false` opcional |
| `GET` `PATCH` `DELETE` | `/schedule/activities/{id}/` | professor | Detalhar, concluir, editar, ligar/desligar lembrete, apagar |
| `GET` | `/wellbeing/categories/` | autenticado | Professor vê só `is_active=True` |
| `POST` | `/wellbeing/categories/` | admin | Criar (`name`, `position` opcional). Nome repetido, sem diferenciar maiúscula, recusa com `VALIDATION` em `details.name` |
| `PATCH` `DELETE` | `/wellbeing/categories/{id}/` | admin | Editar `name` e `is_active` (desativar e reativar); excluir só sem módulo vinculado, senão `VALIDATION` em `details.modules` |
| `GET` | `/wellbeing/modules/` | autenticado | Professor vê só `is_published=True` em categoria ativa · `?category=` opcional |
| `POST` | `/wellbeing/modules/` | admin | Criar |
| `GET` `PATCH` `DELETE` | `/wellbeing/modules/{id}/` | autenticado (leitura) · admin (escrita) | Detalhar, editar, apagar |
| `POST` | `/wellbeing/modules/{id}/media/` | admin | Upload de mídia (`multipart/form-data`) |
| `DELETE` | `/wellbeing/modules/{id}/media/{media_id}/` | admin | Remover mídia |
| `POST` | `/notifications/devices/` | autenticado | Registra token Expo; `201` com o dispositivo, incluindo o `id` usado no `DELETE` |
| `DELETE` | `/notifications/devices/{id}/` | autenticado | Desativa |
| `GET` | `/notifications/` | autenticado | Sino do app: as do próprio usuário, da mais recente à mais antiga |
| `GET` | `/reports/summary/` | admin | Os três números |
| `GET` | `/reports/lesson-plans/` | admin | Relatório de planos de aula · `?start_date=&end_date=&institution=` opcionais |
| `GET` | `/reports/lesson-plans/export/` | admin | O mesmo filtro, um plano por linha · `?file_type=csv` (padrão) ou `xlsx` |
| `GET` | `/reports/teachers/` | admin | Uso por professor, paginado · mesmo filtro |
| `GET` | `/reports/teachers/export/` | admin | A tabela inteira de uso por professor · `?file_type=csv` (padrão) ou `xlsx` |
| `GET` | `/reports/daily-summary/` | autenticado | "Atividade do dia" do app · `?starts_after=&starts_before=` obrigatório |
| `GET` | `/health/` | público | Postgres + Redis |
| `GET` | `/schema/` | público em dev | OpenAPI 3 |

`photo` em `GET /auth/me/` é a URL absoluta do storage (`null` sem foto). O app usa essa URL como veio.

`PATCH /auth/me/` aceita `name` e `photo`. Sem `photo` no corpo, a atual permanece. `photo: null` no JSON, ou o campo vazio no `multipart/form-data`, remove. `email`, `role`, `is_active`, `is_staff` e `memberships` seguem somente leitura. A resposta é a do `GET`.

`POST /auth/password/` responde `204`. Senha atual errada volta `VALIDATION` em `current_password`. A nova senha exige 8 caracteres, uma maiúscula, uma minúscula, um número e um caractere que não seja letra, número nem espaço.

`POST /auth/password/reset/` recebe `email` e responde `204` exista a conta ou não — a resposta nunca revela quem é cadastrado. Conta ativa recebe o e-mail; pedir de novo é o "reenviar". O link é `PASSWORD_RESET_URL` com `uid` e `token` (padrão `iara://new-password?uid={uid}&token={token}`) e vale por 72 horas.

`POST /auth/password/reset/confirm/` responde `204`. Link inválido, expirado ou já usado volta `VALIDATION` em `token`; senha fora da política, em `new_password`, com a mesma política da troca logada. O mesmo endpoint define a primeira senha do professor convidado. Ao definir a senha, todo refresh token aberto da conta vai para a blacklist.

`POST /lesson-plans/` responde `202` com o plano inteiro (`id`, `status` `PENDING`); só `title`, `subject`, `grade` e `topic` são obrigatórios, com `duration_minutes` 50 e `notes` vazio por padrão. Na listagem, `search` busca parte do título e `subject` compara a disciplina inteira, os dois sem diferenciar maiúsculas. `content` é `null` até `COMPLETED` e depois segue `PlanContent`: `objectives` e `resources` (listas de texto), `steps` (`title`, `duration_minutes`, `description`) e `assessment`.

**Feedback do plano (só acréscimos).** `POST /feedback/` recebe `action` (`APPROVE`, `REJECT` ou `REFINE`), `instructions` (obrigatório e não só espaços no `REFINE`, até 1.000; ignorado nos outros) e `generation` opcional, o `id` da versão vista na tela. `APPROVE` responde `200` com o plano apontando `approved_generation`, sem gerar. `REJECT` e `REFINE` respondem `202` com o plano; a versão nova sai em `current_generation` e o app volta ao polling de `GET /lesson-plans/{id}/`. Voltam `VALIDATION` em `status`: `generation` que não é a versão mais recente, versão não concluída ou já respondida, e plano já aprovado. Limite de regenerações atingido volta `VALIDATION` em `action`; plano de outro professor, `404`. A leitura do plano ganha `current_generation` (`id`, `version`, `status`, `refinement_instructions`, `feedback`, `feedback_at`, `created_at`) e `approved_generation` (`id` ou `null`).

`POST /schedule/lessons/` responde `201` com a aula inteira, `id` incluído; o `PATCH` devolve o mesmo formato. `title` é opcional: vazio, a aula leva o nome de `subject`, e sem os dois volta `VALIDATION` em `title`. A turma vai em `class_group` e a sala em `location`. Na listagem, `starts_after` e `starts_before` entram nos dois limites (`>=` e `<=`), e as aulas canceladas aparecem, com `is_canceled`.

`POST /schedule/activities/` responde `201` com a atividade inteira, `id` incluído; o `PATCH` devolve o mesmo formato. Só `title` e `starts_at` são obrigatórios. `reminder_enabled` (padrão `true`) liga ou desliga o lembrete push daquela atividade. Na listagem, `has_lesson=true` traz só as atividades com aula e `false`, só as avulsas.

**Campo opcional de entrada não declara `default` no serializer.** O `openapi-typescript` trata campo com `default` como obrigatório no tipo gerado. O valor padrão fica no service ou no model, e `core/tests/test_schema.py` impede que isso volte.

Na mídia de bem-estar, `size_bytes` vale para todo tipo e `page_count` só para PDF; os dois são `null` na mídia enviada antes de existirem. `body` do módulo é markdown, e o schema diz isso.

`GET /notifications/` devolve `id`, `kind` (`ACTIVITY_REMINDER`, `LESSON_PLAN_COMPLETED` ou `LESSON_PLAN_FAILED`), `title`, `message` e `created_at`, paginado. Não há lida/não lida.

`GET /reports/daily-summary/` recebe o início e o fim do dia no fuso do app (UTC na query) e devolve `lesson_plans` (criados no intervalo, em qualquer status), `lessons` (que começam no intervalo, sem as canceladas) e `activities` (que começam no intervalo). `starts_before` antes de `starts_after` volta `VALIDATION`.

Os dois endpoints de recuperação ignoram o header `Authorization` (`authentication_classes = []`): um access token vencido no app não pode virar `401` numa tela de quem está deslogado. Fluxo completo em `architecture-core.md` §5.3.

### 6.2 Convenções

- Recursos no **plural**, kebab-case (`lesson-plans`).
- Ação que não é CRUD vira `@action` com verbo (`/retry/`).
- **Toda** listagem paginada.
- Filtro por querystring, nunca por rota.
- `GET /schedule/lessons/` **exige** `starts_after` e `starts_before`. Sem isso, o app baixa o histórico inteiro na primeira abertura.

### 6.3 Permissões

**A defesa real não é a classe de permissão — é o queryset:**

```python
class LessonPlanViewSet(viewsets.ModelViewSet):
    def get_queryset(self):
        return LessonPlan.objects.filter(teacher=self.request.user)
```

Filtrar na origem torna vazamento entre professores estruturalmente impossível: o objeto de outro nem entra no conjunto, e `{id}` de terceiro devolve 404 naturalmente. Permissão por objeto é a segunda linha, não a primeira.

### 6.4 Throttle de geração

```python
class LessonPlanGenerationThrottle(UserRateThrottle):
    scope = "lesson_plan_generation"     # 20/day
```

Aplicado no `POST` de `/lesson-plans/` e no de `/feedback/` com `REJECT` ou `REFINE`, com a mesma cota; `APPROVE` não gasta cota. Protege orçamento de LLM contra bug de retry no cliente — que é justamente onde o dinheiro some sem ninguém perceber.

**Throttle de recuperação de senha.** `PasswordResetThrottle(AnonRateThrottle)`, escopo `password_reset`, 5 por hora **por IP**, nos dois endpoints públicos de `/auth/password/reset/`. Sem ele, o endpoint vira disparador de e-mail para qualquer endereço e queima a cota do provedor.

## 7. Configuração e tasks

```python
# config/settings/base.py
AUTH_USER_MODEL = "accounts.User"          # antes da primeira migration
USE_TZ = True
TIME_ZONE = "America/Maceio"               # apenas renderização; banco em UTC

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication"
    ],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_PAGINATION_CLASS": "core.pagination.DefaultPagination",
    "PAGE_SIZE": 20,
    "EXCEPTION_HANDLER": "core.exception_handler.handler",
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_THROTTLE_RATES": {
        "lesson_plan_generation": "20/day",
        "password_reset": "5/hour",
    },
}

# E-mail — a fronteira é o backend de e-mail do Django (architecture-core.md §11.7)
EMAIL_BACKEND = os.environ.get("EMAIL_BACKEND", "django.core.mail.backends.smtp.EmailBackend")
EMAIL_HOST = os.environ.get("EMAIL_HOST", "localhost")          # + PORT, USER, PASSWORD, USE_TLS
DEFAULT_FROM_EMAIL = os.environ.get("DEFAULT_FROM_EMAIL", "IARA <nao-responda@localhost>")
PASSWORD_RESET_URL = os.environ.get(                            # página web do backend
    "PASSWORD_RESET_URL", "http://localhost:8000/password/new/?uid={uid}&token={token}"
)
PASSWORD_RESET_TIMEOUT = 60 * 60 * 24 * 3                       # 72 h, convite e recuperação

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=30),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=14),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
}

CELERY_BEAT_SCHEDULE = {
    "scan-upcoming-activities": {
        "task": "notifications.tasks.scan_upcoming_activities",
        "schedule": crontab(minute="*/5"),
    },
}

CELERY_TASK_ROUTES = {
    "lesson_plans.tasks.*": {"queue": "llm"},
    "notifications.tasks.*": {"queue": "default"},
    "accounts.tasks.*": {"queue": "default"},
}
```

> `DEFAULT_PERMISSION_CLASSES = IsAuthenticated` é a decisão de segurança mais barata do projeto: endpoint novo nasce fechado. Abrir é explícito; esquecer não expõe.

**Duas filas, não uma.** Geração de plano leva dezenas de segundos. Sem separar, uma fila de planos atrasa a varredura de notificação e o professor perde o lembrete. Custa uma linha e um argumento no comando do worker.

**`dev.py`:**

```python
DEBUG = True
ALLOWED_HOSTS = ["localhost", "127.0.0.1", "192.168.0.10"]   # IP da LAN para o Expo
CORS_ALLOWED_ORIGINS = ["http://localhost:3000"]             # porta do Vite neste projeto
STORAGES = {"default": {"BACKEND": "django.core.files.storage.FileSystemStorage"}}
EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"  # e-mail no terminal do worker
```

**`prod.py`** fica incompleto até a infraestrutura ser definida. Certo desde já: `DEBUG = False`, `CORS_ALLOWED_ORIGINS` explícito (nunca `CORS_ALLOW_ALL_ORIGINS`), storage S3-compatível, Sentry ativo.

---

# PARTE II — `apps/ia`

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

---

# PARTE III — `apps/frontend`

## 9. Stack real

O projeto já está scaffoldado. Esta é a stack em uso:

| Item | Escolha |
|---|---|
| Framework | **React 19** + **TanStack Start** sobre **Vite 8**, em modo SPA (ver §12.1) |
| Roteamento | **TanStack Router** — file-based em `src/routes/`, com `routeTree.gen.ts` gerado |
| Estilo | **Tailwind CSS v4** via `@tailwindcss/vite` |
| Estado de servidor | `@tanstack/react-query` 5. Sem Redux |
| Tabelas | `@tanstack/react-table` **9** — a API difere da v8; não copiar exemplo da v8 |
| Formulários | `react-hook-form` 7 + `zod` 4 + `@hookform/resolvers` |
| Tipos da API | `openapi-typescript` 7 (`bun run gen:api`) |
| Testes | `vitest` + Testing Library + `@vitest/coverage-v8`, em `jsdom`; config em `vitest.config.ts`, limite de 90% (regra 12 do `CLAUDE.md`), excluindo os `*.gen.ts` |
| Lint e formato | **Biome** — tabs, aspas duplas |
| Gerenciador | **bun** |
| Alias de import | `#/*` → `./src/*` |
| Porta de dev | **3000** |

### 9.1 Sobre componentes com Tailwind

A stack escolhida não traz biblioteca de componentes pronta — diferente de uma lib como Ant Design, tabela, modal e formulário são montados. Isso é mais trabalho.

**Consequência assumida:** a disciplina de **sete telas e nada mais** passa a ser ainda mais importante. Recomendação prática: usar primitivos acessíveis prontos (padrão Radix / shadcn, que são componentes copiados para o projeto e estilizados com Tailwind) em vez de escrever `<dialog>` e dropdown do zero. Acessibilidade de modal e menu é onde mais se perde tempo sem perceber.

## 10. Estrutura

```
apps/frontend/
├── src/
│   ├── routes/                    # TanStack Router — file-based
│   │   ├── __root.tsx             # providers e shell HTML
│   │   ├── login.tsx
│   │   ├── _admin.tsx             # layout autenticado + guarda de sessão
│   │   └── _admin/
│   │       ├── index.tsx          # dashboard
│   │       ├── teachers.tsx
│   │       └── wellbeing.tsx
│   ├── routeTree.gen.ts           # GERADO por `tsr generate` — não editar
│   ├── router.tsx
│   ├── api/
│   │   ├── client.ts              # fetch + auth + refresh + erro
│   │   ├── types.gen.ts           # GERADO do OpenAPI — não editar
│   │   ├── teachers.ts
│   │   ├── wellbeing.ts
│   │   └── reports.ts
│   ├── auth/
│   │   ├── auth-context.tsx
│   │   ├── storage.ts
│   │   └── refresh.ts             # fila de refresh
│   ├── components/
│   ├── lib/
│   └── styles.css
├── biome.json
├── tsr.config.json
├── vite.config.ts
└── package.json
```

**Dois arquivos gerados, nunca editados:** `routeTree.gen.ts` (pelo `tsr generate`) e `types.gen.ts` (pelo `openapi-typescript`).

```mermaid
flowchart TB
    rt["routes/<br/><i>screens</i>"] --> hk["api/*.ts<br/><i>TanStack Query hooks</i>"]
    hk --> cl["api/client.ts<br/><i>fetch + auth + errors</i>"]
    cl --> tp["api/types.gen.ts<br/><i>generated from OpenAPI</i>"]
    cl --> be(["backend /api/v1/"])
    cl --> rf["auth/refresh.ts<br/><i>refresh queue</i>"]
    rt --> cp["components/<br/><i>Tailwind</i>"]

    classDef g fill:#fff4e6,stroke:#d97706,color:#7c2d12
    class tp g
```

**Nenhuma rota chama `fetch` direto.** Toda chamada passa por um hook em `api/`. É o que mantém erro, refresh e cache em um lugar só.

**`_admin.tsx` é rota de layout sem segmento de URL.** Menu lateral, barra superior e rodapé vivem nela, uma vez, e as três telas internas renderizam no `<Outlet />` — as URLs continuam `/`, `/teachers` e `/wellbeing`. A mesma rota manda para `/login` quem não tem sessão ou não é `ADMIN`. O desenho do layout está na skill `iara-ui`.

## 11. Telas

Quatro, e só.

| Rota | Tela | Conteúdo |
|---|---|---|
| `/login` | Login | E-mail + senha |
| `/` | Dashboard | Os três números de `/reports/summary/` |
| `/teachers` | Professores | Tabela + criar/editar + vincular a instituição |
| `/wellbeing` | Bem-estar | Tabela de módulos + CRUD + upload de mídia |

> Nenhuma tela nova sem tirar outra. O painel é o único item cujo escopo cresce sem ninguém autorizar.

**Todo texto visível é em português.** Só o código é em inglês.

## 12. Regras do frontend

### 12.1 TanStack Start não é um segundo backend

TanStack Start suporta *server functions*. É tentador resolver alguma coisa ali — "só esse endpoint, é mais rápido".

**Não fazer.** Toda regra de negócio e todo acesso a dado vive no Django. Se o frontend passar a ter lógica de servidor:

- passam a existir duas fontes de verdade e duas camadas de autorização;
- o app mobile não enxerga essa lógica, e os dois clientes divergem;
- o deploy deixa de ser um artefato estático e vira mais um runtime para pedir à infraestrutura.

**Regra:** o frontend é cliente. O que ele faz no servidor é, no máximo, servir arquivo estático.

**Decisão: modo SPA, sem Nitro.** `vite.config.ts` usa `tanstackStart({ spa: { enabled: true } })` e o plugin `nitro` foi removido. Porquê: o token vive em `localStorage` (§12.3), que não existe no servidor, e o artefato passa a ser estático.

- `dist/client/` é o que se publica; o shell fica em `_shell.html`. `dist/server/` só serve para prerenderizar o shell e não é publicado.
- O host estático precisa redirecionar toda rota para `/_shell.html` (alternativa: `spa.prerender.outputPath: "/index"`). Escolha adiada até a infraestrutura de produção ser definida (§18).

### 12.2 Tipos gerados, não escritos

```json
{
  "scripts": {
    "gen:api": "openapi-typescript http://localhost:8000/api/v1/schema/ -o src/api/types.gen.ts"
  }
}
```

`types.gen.ts` é **commitado** e **nunca editado à mão**. Se o backend mudar um campo, `bun run gen:api` e o TypeScript aponta cada lugar quebrado.

### 12.3 Autenticação no browser

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant P as React panel
    participant S as localStorage
    participant A as API

    U->>P: email + password
    P->>A: POST /auth/token/
    A-->>P: access + refresh
    P->>S: store pair
    P->>U: redirect to /

    Note over P,A: normal call
    P->>A: GET /teachers/ + Bearer
    A-->>P: 200

    Note over P,A: access expired
    P->>A: GET /teachers/ + Bearer
    A-->>P: 401
    P->>P: hold new calls, enqueue them
    P->>A: POST /auth/token/refresh/
    alt refresh valid
        A-->>P: new pair
        P->>S: update
        P->>A: replay queued calls
    else refresh invalid
        A-->>P: 401
        P->>S: clear
        P->>U: back to /login
    end
```

**Fila de refresh é obrigatória.** Se a tela dispara três requisições e as três tomam 401 juntas, sem fila são três refreshes concorrentes — e com `ROTATE_REFRESH_TOKENS` ativo, o primeiro invalida os outros dois e o usuário é deslogado sem motivo aparente. Difícil de reproduzir, trivial de prevenir.

**Onde guardar o token — trade-off assumido.** `localStorage`, com a limitação registrada: acessível por JavaScript, logo vulnerável a XSS. A alternativa correta — cookie `httpOnly` — exige, com origens separadas, CORS com credenciais e proteção CSRF, o que não cabe no escopo. **Mitigação:** access token de 30 minutos, nada de `dangerouslySetInnerHTML`, dependências atualizadas.

### 12.4 Estado — TanStack Query

```ts
export const queryKeys = {
	teachers: ["teachers"] as const,
	wellbeingModules: ["wellbeing", "modules"] as const,
	reportSummary: ["reports", "summary"] as const,
}
```

- Uma chave por recurso, exportada de um lugar só — chave inline duplicada é cache que não invalida.
- Toda mutação invalida a chave que afeta, no `onSuccess`.
- `useState` só para o que é de fato local: modal aberto, campo de busca, passo do formulário.

### 12.5 Paginação

O DRF devolve `{ count, next, previous, results }`. A tabela consome `results` e usa `count` para o total. **Paginação server-side desde o começo** — trocar client-side por server-side depois é reescrever a tela.

### 12.6 Erros do backend nos campos do formulário

O contrato de erro traz `details` por campo. Alimentar direto os campos em vez de mostrar um toast genérico. Custa pouco e é a diferença entre um painel usável e um frustrante.

### 12.7 Ambiente

```bash
# .env.example
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

Só variáveis com prefixo `VITE_` chegam ao bundle. **Tudo que chega ao bundle é público** — nunca colocar segredo.

---

# PARTE IV — MONOREPO

## 13. Ambiente local

Sem Docker. Postgres e Redis nativos.

```mermaid
flowchart LR
    subgraph machine["developer machine"]
        subgraph native["native services"]
            pg[("postgresql@16<br/>:5432")]
            rd[("redis<br/>:6379")]
        end
        subgraph procs["honcho -f Procfile.dev"]
            web["runserver :8000"]
            wrk["celery worker"]
            bt["celery beat"]
        end
        fe["bun run dev :3000"]
    end
    llm["LLM API<br/><i>internet</i>"]

    web --> pg
    web --> rd
    rd --> wrk
    bt --> rd
    wrk --> pg
    wrk --> llm
    fe -->|"CORS"| web
```

```bash
# uma vez
brew install postgresql@16 redis
brew services start postgresql@16 redis
python -m venv .venv && source .venv/bin/activate
pip install -r apps/backend/requirements/dev.txt
pip install -e apps/ia
cd apps/frontend && bun install
```

```
# apps/backend/Procfile.dev
web:    python manage.py runserver 0.0.0.0:8000
worker: celery -A config worker -l info -Q llm,default
beat:   celery -A config beat -l info
```

```bash
# terminal 1
cd apps/backend && honcho -f Procfile.dev start
# terminal 2
cd apps/frontend && bun run dev
```

> **O worker não recarrega código.** Alterou task, service ou qualquer coisa em `apps/ia`, reinicie o worker. É o erro nº 1 de quem vem de Docker Compose: o código muda, o comportamento não, e se perde meia hora.

## 14. CI

Sem Docker, o CI é o que substitui a paridade de ambiente entre as máquinas dos dois desenvolvedores.

| Job | Roda |
|---|---|
| `backend` | `ruff` · `migrate` em banco limpo · `pytest` |
| `ia` | `ruff` · `pytest` — **sem Django, sem banco, sem rede** |
| `frontend` | `biome ci` · `tsc --noEmit` · `vitest run --coverage` · `bun run build` |

`migrate` em banco vazio a cada push é o teste que pega migration quebrada antes de virar problema na máquina do outro dev.

**`apps/ia` roda seus testes sozinho, em segundos.** Esse é o retorno concreto de tê-lo como pacote separado.

## 15. Migrations

**Ordem obrigatória na primeira rodada:**

1. `accounts` — `User`, `Institution`, `Membership`. **Antes de qualquer `migrate`.**
2. `lesson_plans`
3. `schedule` — depende de `lesson_plans`
4. `wellbeing`
5. `notifications` — depende de `schedule`

Migration nunca é editada depois de aplicada em outra máquina; correção é migration nova. Migration de dados separada da de schema.

## 16. Testes

| Prioridade | Onde | Por quê |
|---|---|---|
| **Alta** | `apps/ia` | Validação e reparo de schema, sem rede |
| **Alta** | `services.py` de `lesson_plans` e `notifications` | É onde a regra vive |
| **Alta** | Varredura com `freezegun` | Bug de timezone só aparece com tempo controlado |
| **Alta** | Isolamento entre professores | Um teste que garante 404 no recurso alheio |
| Média | Views — status e formato de erro | Contrato com os dois clientes |
| Baixa | Models | ORM já é testado pelo Django |

`pytest` + `pytest-django` + `factory-boy` + `freezegun`. **Mock só na fronteira** — `ia.client`. Se o teste precisa mockar algo dentro de um domínio, a fronteira está no lugar errado.

## 17. Checklist do primeiro dia

**`apps/backend`**
- [ ] Projeto Django criado dentro de `apps/backend/`
- [ ] `AUTH_USER_MODEL = "accounts.User"` **antes** do primeiro `migrate`
- [ ] `User` com login por e-mail e `UserManager` próprio
- [ ] `Institution` e `Membership` na primeira migration
- [ ] `BaseModel` em `core/` com UUID e timestamps
- [ ] `USE_TZ = True`, `TIME_ZONE = "America/Maceio"`
- [ ] `/api/v1/` no `urls.py`
- [ ] `DEFAULT_PERMISSION_CLASSES = IsAuthenticated`
- [ ] `exception_handler` e paginação padrão
- [ ] Celery com filas `llm` e `default` e uma task trivial rodando
- [ ] Beat disparando `scan_upcoming_activities`
- [ ] `drf-spectacular` servindo `/api/v1/schema/`
- [ ] `django-cors-headers` liberando `http://localhost:3000`
- [ ] `STORAGES` apontando para `media/` local

**`apps/ia`**
- [ ] `pyproject.toml` e `pip install -e apps/ia` funcionando
- [ ] `generate_lesson_plan` devolvendo `GeneratedPlan` validado
- [ ] Configuração vindo do ambiente, **sem** `django.conf.settings`
- [ ] `pytest` verde sem Django e sem rede

**`apps/frontend`**
- [ ] `@tanstack/react-query` instalado e provider montado
- [ ] `bun run gen:api` gerando `src/api/types.gen.ts`
- [ ] `client.ts` com Bearer, tradução de erro e fila de refresh
- [ ] Rota `/login` autenticando contra o backend local
- [ ] `biome ci` limpo
- [ ] Vitest + Testing Library instalados e `vitest run --coverage` verde

**Monorepo**
- [ ] `.env.example` versionado em `apps/backend` e `apps/frontend`
- [ ] CI com os três jobs

## 18. Pendências de projeto em aberto

Nenhuma bloqueia o início da implementação — todas foram isoladas atrás de configuração.

| Item | Impacto neste repo |
|---|---|
| Provedor de LLM — Qwen ou OpenAI | Duas variáveis de ambiente em `apps/ia`. Nenhuma linha de código |
| Quais três números do relatório | `backend/reports/services.py` e a rota `/` do frontend |
| Infraestrutura de produção | `config/settings/prod.py` e onde servir o build do frontend |
| Provedor de storage de mídia | Uma chave em `STORAGES` |
| §0–§1 | Escopo, convenção de idioma e estrutura do monorepo | este arquivo |
| §2–§3 | Backend — estrutura e camadas | [`architecture-web-backend-structure.md`](architecture-web-backend-structure.md) |
| §4.1–§4.3 | Backend — modelo de dados, `accounts`, `lesson_plans` | [`architecture-web-backend-domains-core.md`](architecture-web-backend-domains-core.md) |
| §4.4–§4.8 | Backend — `schedule`, `wellbeing`, `notifications`, `reports`, `ai_providers` | [`architecture-web-backend-domains-support.md`](architecture-web-backend-domains-support.md) |
| §5–§7 | Backend — `core/`, API (superfície, convenções, permissões, throttle) e configuração | [`architecture-web-backend-api.md`](architecture-web-backend-api.md) |
| §8 | `apps/ia` | [`architecture-web-ia.md`](architecture-web-ia.md) |
| §9–§12 | `apps/frontend` | [`architecture-web-frontend.md`](architecture-web-frontend.md) |
| §13–§18 | Monorepo — ambiente local, CI, migrations, testes, checklist e pendências | [`architecture-web-monorepo.md`](architecture-web-monorepo.md) |
