# Arquitetura web — backend: modelo de dados, `accounts` e `lesson_plans` (§4.1–§4.3)

Parte de [`architecture-web.md`](architecture-web.md), que traz o índice, o escopo e a convenção de idioma. A numeração das seções (§) é a do documento único original, para que as referências `architecture-web.md §N` continuem valendo.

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
