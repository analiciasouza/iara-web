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

## 6. API

### 6.1 Superfície `/api/v1/`

| Método | Rota | Quem | O que |
|---|---|---|---|
| `POST` | `/auth/token/` | público | Login — devolve access + refresh |
| `POST` | `/auth/token/refresh/` | público | Rotaciona o par |
| `POST` | `/auth/logout/` | autenticado | Blacklist do refresh |
| `GET` `PATCH` | `/auth/me/` | autenticado | Perfil + vínculos. `PATCH` altera só `name` e `photo` |
| `POST` | `/auth/password/` | autenticado | Troca a própria senha (`current_password`, `new_password`) |
| `GET` `POST` | `/teachers/` | admin | Listar, criar |
| `GET` `PATCH` | `/teachers/{id}/` | admin | Detalhar, editar, desativar |
| `GET` `POST` | `/institutions/` | admin | Listar, criar |
| `POST` | `/institutions/{id}/memberships/` | admin | Vincular professor por e-mail |
| `GET` `POST` | `/lesson-plans/` | professor | Listar os seus · **`POST` → 202** |
| `GET` `DELETE` | `/lesson-plans/{id}/` | professor | Detalhar (polling), apagar |
| `POST` | `/lesson-plans/{id}/retry/` | professor | Reenfileira quando `status=FAILED` |
| `GET` `POST` | `/schedule/lessons/` | professor | `?starts_after=&starts_before=` obrigatório |
| `GET` `PATCH` `DELETE` | `/schedule/lessons/{id}/` | professor | — |
| `GET` `POST` | `/schedule/activities/` | professor | — |
| `PATCH` `DELETE` | `/schedule/activities/{id}/` | professor | Concluir, editar, apagar |
| `GET` | `/wellbeing/categories/` | autenticado | — |
| `GET` | `/wellbeing/modules/` | autenticado | Professor vê só `is_published=True` |
| `POST` | `/wellbeing/modules/` | admin | Criar |
| `GET` `PATCH` `DELETE` | `/wellbeing/modules/{id}/` | autenticado (leitura) · admin (escrita) | Detalhar, editar, apagar |
| `POST` | `/wellbeing/modules/{id}/media/` | admin | Upload de mídia (`multipart/form-data`) |
| `DELETE` | `/wellbeing/modules/{id}/media/{media_id}/` | admin | Remover mídia |
| `POST` | `/notifications/devices/` | autenticado | Registra token Expo |
| `DELETE` | `/notifications/devices/{id}/` | autenticado | Desativa |
| `GET` | `/reports/summary/` | admin | Os três números |
| `GET` | `/health/` | público | Postgres + Redis |
| `GET` | `/schema/` | público em dev | OpenAPI 3 |

`photo` em `GET /auth/me/` é a URL absoluta do storage (`null` sem foto). O app usa essa URL como veio.

`PATCH /auth/me/` aceita `name` e `photo`. Sem `photo` no corpo, a atual permanece. `photo: null` no JSON, ou o campo vazio no `multipart/form-data`, remove. `email`, `role`, `is_active`, `is_staff` e `memberships` seguem somente leitura. A resposta é a do `GET`.

`POST /auth/password/` responde `204`. Senha atual errada volta `VALIDATION` em `current_password`. A nova senha exige 8 caracteres, uma maiúscula, uma minúscula, um número e um caractere que não seja letra, número nem espaço.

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

Aplicado só no `POST` de `/lesson-plans/`. Protege orçamento de LLM contra bug de retry no cliente — que é justamente onde o dinheiro some sem ninguém perceber.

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
    "DEFAULT_THROTTLE_RATES": {"lesson_plan_generation": "20/day"},
}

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
```

**`prod.py`** fica incompleto até a infraestrutura ser definida. Certo desde já: `DEBUG = False`, `CORS_ALLOWED_ORIGINS` explícito (nunca `CORS_ALLOW_ALL_ORIGINS`), storage S3-compatível, Sentry ativo.

