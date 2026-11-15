# Arquitetura web — backend: `core/`, API e configuração (§5–§7)

Parte de [`architecture-web.md`](architecture-web.md), que traz o índice, o escopo e a convenção de idioma. A numeração das seções (§) é a do documento único original, para que as referências `architecture-web.md §N` continuem valendo.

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
| `POST` `DELETE` | `/wellbeing/modules/{id}/cover/` | admin | Enviar (`multipart/form-data`, campo `cover`) ou remover a capa; os dois devolvem o módulo |
| `POST` | `/notifications/devices/` | autenticado | Registra token Expo; `201` com o dispositivo, incluindo o `id` usado no `DELETE` |
| `DELETE` | `/notifications/devices/{id}/` | autenticado | Desativa |
| `GET` | `/notifications/` | autenticado | Sino do app: as do próprio usuário, da mais recente à mais antiga |
| `GET` | `/reports/summary/` | admin | Os três números |
| `GET` | `/reports/lesson-plans/` | admin | Relatório de planos de aula · `?start_date=&end_date=&institution=` opcionais |
| `GET` | `/reports/lesson-plans/export/` | admin | O mesmo filtro, um plano por linha · `?file_type=csv` (padrão) ou `xlsx` |
| `GET` | `/reports/teachers/` | admin | Uso por professor, paginado · mesmo filtro |
| `GET` | `/reports/teachers/export/` | admin | A tabela inteira de uso por professor · `?file_type=csv` (padrão) ou `xlsx` |
| `GET` | `/reports/daily-summary/` | autenticado | "Atividade do dia" do app · `?starts_after=&starts_before=` obrigatório |
| `GET` `POST` | `/ai/providers/` | admin | Listar, criar provedor de IA (nasce inativo) |
| `GET` `PATCH` `DELETE` | `/ai/providers/{id}/` | admin | Detalhar, editar, apagar · sem `PUT` |
| `POST` | `/ai/providers/{id}/activate/` | admin | Torna este o ativo e desativa o anterior |
| `POST` | `/ai/providers/{id}/test/` | admin | Testa a conexão com o provedor |
| `GET` | `/ai/providers/{id}/models/` | admin | Modelos que o provedor expõe |
| `GET` | `/health/` | público | Postgres + Redis |
| `GET` | `/schema/` | público em dev | OpenAPI 3 |

`photo` em `GET /auth/me/` é a URL absoluta do storage (`null` sem foto). O app usa essa URL como veio.

`PATCH /auth/me/` aceita `name` e `photo`. Sem `photo` no corpo, a atual permanece. `photo: null` no JSON, ou o campo vazio no `multipart/form-data`, remove. `email`, `role`, `is_active`, `is_staff` e `memberships` seguem somente leitura. A resposta é a do `GET`.

`POST /auth/password/` responde `204`. Senha atual errada volta `VALIDATION` em `current_password`. A nova senha exige 8 caracteres, uma maiúscula, uma minúscula, um número e um caractere que não seja letra, número nem espaço.

`POST /auth/password/reset/` recebe `email` e responde `204` exista a conta ou não — a resposta nunca revela quem é cadastrado. Conta ativa recebe o e-mail; pedir de novo é o "reenviar". O link é `PASSWORD_RESET_URL` com `uid` e `token` (padrão `iara://new-password?uid={uid}&token={token}`) e vale por 72 horas.

**Página web de definir senha** (fora de `/api/v1/`, não faz parte do contrato do app): `GET/POST /password/new/?uid=&token=`, em `accounts/pages.py`. É o destino do link do e-mail. Formulário HTML do Django com CSRF, sem recurso externo. O único JavaScript é um script inline que mostra e oculta a senha; sem ele, o botão fica oculto e o formulário funciona igual. A página confere o link sem gastar o token (`services.password_link_user`) e define a senha por `services.confirm_password_reset`, com a mesma política e a mesma revogação de sessões da API. Responde com `Referrer-Policy: same-origin` e `Cache-Control: no-store`, porque o token está na URL. Não usar `no-referrer`: com ele o navegador envia `Origin: null` no POST e o CSRF do Django recusa o formulário.

`POST /auth/password/reset/confirm/` responde `204`. Link inválido, expirado ou já usado volta `VALIDATION` em `token`; senha fora da política, em `new_password`, com a mesma política da troca logada. O mesmo endpoint define a primeira senha do professor convidado. Ao definir a senha, todo refresh token aberto da conta vai para a blacklist.

`POST /lesson-plans/` responde `202` com o plano inteiro (`id`, `status` `PENDING`); só `title`, `subject`, `grade` e `topic` são obrigatórios, com `duration_minutes` 50 e `notes` vazio por padrão. Na listagem, `search` busca parte do título e `subject` compara a disciplina inteira, os dois sem diferenciar maiúsculas. `content` é `null` até `COMPLETED` e depois segue `PlanContent`: `objectives` e `resources` (listas de texto), `steps` (`title`, `duration_minutes`, `description`) e `assessment`.

**Feedback do plano (só acréscimos).** `POST /feedback/` recebe `action` (`APPROVE`, `REJECT` ou `REFINE`), `instructions` (obrigatório e não só espaços no `REFINE`, até 1.000; ignorado nos outros) e `generation` opcional, o `id` da versão vista na tela. `APPROVE` responde `200` com o plano apontando `approved_generation`, sem gerar. `REJECT` e `REFINE` respondem `202` com o plano; a versão nova sai em `current_generation` e o app volta ao polling de `GET /lesson-plans/{id}/`. Voltam `VALIDATION` em `status`: `generation` que não é a versão mais recente, versão não concluída ou já respondida, e plano já aprovado. Limite de regenerações atingido volta `VALIDATION` em `action`; plano de outro professor, `404`. A leitura do plano ganha `current_generation` (`id`, `version`, `status`, `refinement_instructions`, `feedback`, `feedback_at`, `created_at`) e `approved_generation` (`id` ou `null`).

`POST /schedule/lessons/` responde `201` com a aula inteira, `id` incluído; o `PATCH` devolve o mesmo formato. `title` é opcional: vazio, a aula leva o nome de `subject`, e sem os dois volta `VALIDATION` em `title`. A turma vai em `class_group` e a sala em `location`. Na listagem, `starts_after` e `starts_before` entram nos dois limites (`>=` e `<=`), e as aulas canceladas aparecem, com `is_canceled`.

`POST /schedule/activities/` responde `201` com a atividade inteira, `id` incluído; o `PATCH` devolve o mesmo formato. Só `title` e `starts_at` são obrigatórios. `reminder_enabled` (padrão `true`) liga ou desliga o lembrete push daquela atividade, e `reminder_lead_minutes` (padrão `30`; aceita `30`, `60`, `1440`, `4320` e `10080`) define a antecedência — valor fora da lista devolve `400 VALIDATION`. Na listagem, `has_lesson=true` traz só as atividades com aula e `false`, só as avulsas.

**Campo opcional de entrada não declara `default` no serializer.** O `openapi-typescript` trata campo com `default` como obrigatório no tipo gerado. O valor padrão fica no service ou no model, e `core/tests/test_schema.py` impede que isso volte.

Na mídia de bem-estar, `size_bytes` vale para todo tipo e `page_count` só para PDF; os dois são `null` na mídia enviada antes de existirem. `body` do módulo é markdown, e o schema diz isso. O módulo tem `link_url` e `link_title` ([§4.5](architecture-web-backend-domains-support.md#45-wellbeing)): na leitura vêm sempre, com string vazia quando não há link; no `POST` e no `PATCH` são opcionais. Link inválido volta `VALIDATION` em `link_url` ou `link_title`. Foi só acréscimo, sem quebra de contrato. O mesmo vale para `cover`, a URL da capa, que vem `null` no módulo sem capa e só é gravada pela sub-rota `/cover/`; o upload de mídia fora do tipo ou do limite de tamanho volta `VALIDATION` em `file`.

`GET /notifications/` devolve `id`, `kind` (`ACTIVITY_REMINDER`, `LESSON_PLAN_COMPLETED` ou `LESSON_PLAN_FAILED`), `title`, `message` e `created_at`, paginado. Não há lida/não lida.

`GET /reports/daily-summary/` recebe o início e o fim do dia no fuso do app (UTC na query) e devolve `lesson_plans` (criados no intervalo, em qualquer status), `lessons` (que começam no intervalo, sem as canceladas) e `activities` (que começam no intervalo). `starts_before` antes de `starts_after` volta `VALIDATION`.

**`/ai/providers/`** usa `IsAdmin`, como `/teachers/`: anônimo recebe `401` e professor, `403`. A listagem traz o provedor ativo primeiro e depois ordena por nome. A regra do `404` (§6.3) protege recurso de outro professor, e provedor de IA não tem dono. Domínio em `architecture-web-backend-domains-support.md` §4.8.

- **Chave:** `api_key` é só de escrita, obrigatória no `POST`; no `PATCH`, vazia ou ausente mantém a atual. A saída traz `api_key_last4` (`"****"` para chave com menos de 8 caracteres, `null` se a chave salva não puder ser decriptada, para o administrador ainda ver o provedor e recadastrá-la). `encrypted_api_key` nunca sai.
- **`is_active`:** é ignorado no `POST` e no `PATCH`; só muda por `/activate/`, que responde `200` com o provedor. `POST` responde `201`, e `DELETE`, `204`. Apagar o ativo volta `VALIDATION` em `is_active`.
- **`/test/`:** responde `200` com `model`, `latency_ms`, `input_tokens` e `output_tokens`. **`/models/`:** responde `200` com `{"models": [...]}`. Os dois usam timeout de 10 s, não o `timeout_seconds` do provedor, porque o painel espera a resposta.
- **Erros de `/test/` e `/models/`:** chave, modelo ou URL recusados (`LLMPermanentError`) → `400` `VALIDATION`; provedor fora do ar ou lento (`LLMTemporaryError`) → `503` com `code` `INTERNAL_ERROR`, já que o contrato não tem código próprio para isso; `AI_ENCRYPTION_KEY` ausente ou trocada → `500` `INTERNAL_ERROR`. A mensagem sai em pt-BR e sem a chave.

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

