# TODO — `professores-ia-web`

Checklist de progresso da implementação, em ordem cronológica. Vai sendo atualizado a cada fase — ver `docs/prd.md` e `docs/architecture/architecture-web.md` para o detalhamento de cada item.

## Fase 1 — Setup do projeto Django + `accounts` (concluída, PR #2 mesclada)

**Ambiente local**
- [x] Confirmar Postgres nativo rodando (18.6 nesta máquina — diverge da versão 16 da arquitetura, registrado como pendência, não bloqueia o MVP)
- [x] Instalar e subir Redis nativo (`sudo dnf install -y redis`, `systemctl enable --now redis`)
- [x] Criar role de superusuário no Postgres para o desenvolvedor local
- [x] Criar role/banco `professores_ia` dedicado ao projeto

**Projeto Django (`apps/backend/`)**
- [x] `config/` — settings `base.py`/`dev.py`/`prod.py`, `urls.py` com `/api/v1/`, `celery.py`, `wsgi.py`/`asgi.py`
- [x] `AUTH_USER_MODEL` configurado antes da primeira migration
- [x] `core/` — `BaseModel` (UUID + timestamps), `exception_handler.py` (contrato de erro único), `pagination.py` (`DefaultPagination`, PAGE_SIZE=20), `GET /api/v1/health/` (Postgres + Redis)
- [x] `accounts/` — `User` (login por e-mail, `UserManager` próprio), `Institution` (`on_delete=PROTECT`), `Membership` (unique constraint), `services.py` com `create_membership` idempotente por e-mail normalizado
- [x] Autenticação JWT (`simplejwt`) — `/auth/token/`, `/auth/token/refresh/`, `/auth/logout/`, `/auth/me/`
- [x] Endpoints admin — `/teachers/`, `/teachers/{id}/`, `/institutions/`, `/institutions/{id}/memberships/`, todos com `get_queryset()` isolando por papel (nunca 403 mascarando 404)
- [x] `drf-spectacular` servindo `/api/v1/schema/`
- [x] Celery com filas `llm`/`default` e task trivial de smoke test (worker e beat testados manualmente contra Redis real)
- [x] `requirements/base.txt` e `dev.txt`, `.env.example`, `Procfile.dev`, `pytest.ini`, `.coveragerc`

**Correção de reprodutibilidade**
- [x] Detectado: `.env` não era carregado por `manage.py`/`pytest` fora de uma sessão com variáveis exportadas manualmente — rodando os passos documentados do zero, 63 de 73 testes falhavam
- [x] Corrigido: `python-dotenv` adicionado a `requirements/base.txt` e `load_dotenv(BASE_DIR / ".env")` em `config/settings/base.py`
- [x] Reverificado em ambiente limpo (`env -i`) — 73/73 testes passando, 100% de cobertura em `accounts` e `core`

**Governança**
- [x] Regra nova no `CLAUDE.md` — toda dependência Python instalada dentro do `.venv`, nunca no Python do sistema
- [x] Branch `feature/backend-project-setup-accounts` criada a partir de `develop` atualizada
- [x] Commits `45f6899` (scaffold) e `12be573` (este TODO, na ocasião)
- [x] Push para `origin` e PR: base `develop` ← head `feature/backend-project-setup-accounts` — [PR #2](https://github.com/analiciasouza/professores-ia-web/pull/2) (mesclada em `develop`)

## Fase 2 — Pacote `apps/ia` (concluída, branch `feature/ia-package`)

- [x] `apps/ia/pyproject.toml` — pacote Python puro, instalável em modo editável (`pydantic`, `openai`)
- [x] `src/ia/schemas.py` — `PlanStep`, `PlanContent`, `GeneratedPlan` (Pydantic, §8.4)
- [x] `src/ia/exceptions.py` — `LLMTemporaryError`, `LLMPermanentError`
- [x] `src/ia/client.py` — cliente OpenAI-compatível, config via `os.environ` (`LLM_BASE_URL`, `LLM_MODEL`, `LLM_API_KEY`), mapeia erros de transporte/rate-limit para `LLMTemporaryError` e erro de auth/status para `LLMPermanentError`
- [x] `src/ia/prompts.py` — `prompt_version = "v1"`, `LessonPlanContext`, `build_messages`, `build_repair_messages`
- [x] `src/ia/pricing.py` — tabela de custo por modelo (gpt-4o-mini, gpt-4o, qwen-plus), `estimate_cost(...)`
- [x] `src/ia/service.py` — orquestra prompt → client → validação → uma única tentativa de reparo → `GeneratedPlan` ou `LLMPermanentError`
- [x] `src/ia/__init__.py` — superfície pública exata do §8.2 (`generate_lesson_plan`, `GeneratedPlan`, `PlanContent`, `LLMTemporaryError`, `LLMPermanentError`)
- [x] Testes cobrindo: validação na primeira tentativa, reparo bem-sucedido, reparo que falha, erro de transporte propagando como `LLMTemporaryError`, cálculo de custo — mock só na fronteira (`ia.client.complete_chat`)
- [x] `ruff check` limpo e `pytest --cov` — 18 testes, 100% de cobertura, roda sem Django/banco/rede

**Correções de revisão (antes de fechar a fase)**
- [x] Simplificado `ia/__init__.py`: removido o `del client, exceptions, ...` que tentava esconder submódulos internos — não funciona de verdade (`from ia.client import x` continua acessível) e é complexidade sem benefício real; a fronteira contra submódulo interno é convenção de code review (§8.5), não restrição de runtime
- [x] Ajustado `test_public_api.py` para não afirmar uma garantia que o `del` não cumpria
- [x] Detectado e corrigido: venv duplicado — a Fase 1 tinha sido verificada com um `.venv` criado por engano dentro de `apps/backend/` (deveria ser o `.venv` único na raiz, como documentado no `CLAUDE.md`); `apps/ia` foi reinstalado em modo editável no `.venv` da raiz e revalidado lá (18/18 testes, 100% cobertura)
- [x] `.gitignore` restaurado nesta branch (a versão mais completa só existia na branch/PR da Fase 1, na ocasião ainda não mesclada em `develop`)
- [x] `pricing.py` — lookup por prefixo mais longo para nome de snapshot com data (ex.: `gpt-4o-mini-2024-07-18`), evitando custo zerado em toda geração real (commit `f58cd57`)
- [x] `service.py` — `_extract_text` blindado: `choices` vazio ou `content` nulo não vazam mais `KeyError`/`TypeError`; entram no fluxo de reparo e viram `LLMPermanentError` (commit `f58cd57`)
- [x] Suíte revalidada após os fixes: 23 testes, 100% de cobertura, `ruff` limpo

**Pendência sinalizada, não decidida sozinho:** o texto exato do prompt enviado ao LLM em `prompts.py` não está especificado em nenhum documento de arquitetura — é conteúdo versionável (`prompt_version`), não contrato. A versão atual (`v1`) é razoável para destravar a fase, mas deve ser revisada/ajustada ao testar com o provedor real.

**Observação de ambiente:** existe um diretório `apps/backend/` órfão nesta branch (só `.venv` duplicado + cache, sem código-fonte — o código real está na branch/PR da Fase 1). Por pedido explícito, não foi apagado; o `.gitignore` atualizado já evita que ele apareça no `git status`.

## Fase 3 — App `lesson_plans` (implementada, branch `feature/lesson-plans`, [PR #6](https://github.com/analiciasouza/professores-ia-web/pull/6) — mesclada em `develop`)

**`apps/backend/lesson_plans/`**
- [x] `models.py` — `PlanStatus` (PENDING/PROCESSING/COMPLETED/FAILED) e `LessonPlan(BaseModel)` com campos de entrada (`title`, `subject`, `grade`, `topic`, `duration_minutes`, `notes`), de saída (`status`, `content` JSONField, `error_message`) e de metadados (`raw_response`, `model_used`, `prompt_version`, `input_tokens`, `output_tokens`, `estimated_cost`, `generated_at`); `Meta.indexes` em `(teacher, -created_at)`, `ordering = ["-created_at"]`
- [x] `migrations/0001_initial.py` gerada via `makemigrations` (dependência automática de `accounts` pela FK `teacher`); `migrate` aplicado com sucesso nesta máquina
- [x] `services.py` — `request_generation` (cria `PENDING` + `transaction.on_commit`), `run_generation` (`PENDING`→`PROCESSING`→`COMPLETED`/`FAILED`, distinguindo `ia.LLMTemporaryError` de `ia.LLMPermanentError`), `retry_generation` (só reenfileira status `FAILED`, levanta `InvalidRetryError` nos demais casos); nenhum import de `rest_framework`
- [x] `tasks.py` — `generate_lesson_plan_task` só entrypoint, `autoretry_for=(ia.LLMTemporaryError,)`, `retry_backoff=True`, `max_retries=3`, roteada para a fila `llm` (rota já existia em `base.py` desde a Fase 1/2)
- [x] `viewsets.py` — `LessonPlanViewSet` (`GET`/`POST /lesson-plans/`, `GET`/`DELETE /lesson-plans/{id}/`, `POST /lesson-plans/{id}/retry/`); `get_queryset()` filtrado por `teacher=request.user` (404, nunca 403, em recurso alheio); `POST` de criação devolve 202; `LessonPlanGenerationThrottle` (`UserRateThrottle`, scope `lesson_plan_generation`, 20/dia — rate já configurado em `base.py`) aplicado só em `create` via `get_throttles()`
- [x] `serializers.py` (`LessonPlanSerializer`, `LessonPlanCreateSerializer`), `urls.py` (`lesson-plans`, kebab-case), `admin.py`
- [x] `config/settings/base.py` — `"lesson_plans"` em `INSTALLED_APPS`; `config/urls.py` — `lesson_plans.urls` incluído em `/api/v1/`; `pytest.ini` — `--cov=lesson_plans` adicionado
- [x] Testes (`tests/factories.py`, `test_models.py`, `test_services.py`, `test_views.py`): mock só na fronteira `ia.generate_lesson_plan`; cobrem sucesso/`FAILED`/propagação de `LLMTemporaryError` para o retry da task, `retry_generation` restrito a `FAILED`, isolamento entre professores em retrieve/delete/retry (404), criação com 202, contrato de erro de validação, throttle de geração, listagem não afetada pelo throttle de geração
- [x] `ruff check` limpo em `apps/backend`; `pytest --cov` — **100 testes, 100% de cobertura** (mínimo exigido era 90% — regra 12 do CLAUDE.md), incluindo 100% em todos os módulos novos de `lesson_plans`

**Mudança pontual em `apps/ia` (decisão tomada e sinalizada, não coberta pela arquitetura original)**
- [x] `GeneratedPlan` (schema público de `apps/ia`) ganhou o campo `prompt_version: str`, populado em `_build_generated_plan` a partir de `ia.prompts.prompt_version`. Motivo: `LessonPlan.prompt_version` (§4.3) precisa vir de algum lugar, e importar `ia.prompts` diretamente do backend violaria a regra 2 do CLAUDE.md ("o backend importa só a superfície pública") — `prompts` não está em `ia.__all__`. Expor o dado por dentro do já-público `GeneratedPlan` (que já carrega `model_used`, tokens, custo) resolve sem abrir uma brecha na fronteira. `tests/test_service.py` ajustado; suíte de `apps/ia` revalidada em 100% de cobertura (23 testes) após a mudança.

**Outras decisões de implementação assumidas (sem impacto de arquitetura/domínio)**
- [x] `run_generation` monta o contexto para `ia.generate_lesson_plan` como `dict` literal (mesmo formato do `TypedDict LessonPlanContext`), em vez de importar esse tipo do submódulo interno `ia.prompts` — mesma razão da fronteira acima
- [x] Import de `generate_lesson_plan_task` feito localmente dentro do helper privado `_enqueue()` em `services.py`, não no topo do módulo — evita ciclo real de import com `tasks.py` (que importa `from . import services` no topo para delegar a `run_generation`)
- [x] Teste de throttle usa `monkeypatch.setitem` no dict de classe `THROTTLE_RATES` do `LessonPlanGenerationThrottle`, em vez de `override_settings` — verificado que `SimpleRateThrottle.THROTTLE_RATES` é lido uma única vez na importação do módulo, então `override_settings(REST_FRAMEWORK=...)` não invalida o cache e o teste sempre usaria o rate real de produção (20/dia)

Commit `99d0b2f`, push e [PR #6](https://github.com/analiciasouza/professores-ia-web/pull/6) (base `develop`) — mesclado.

## Fase 4 — App `schedule` (implementada, branch `feature/schedule`, [PR #7](https://github.com/analiciasouza/professores-ia-web/pull/7) — mesclada em `develop`)

**`apps/backend/schedule/`**
- [x] `models.py` — `Lesson(BaseModel)` (`teacher`, `lesson_plan` opcional `SET_NULL`, `title`, `subject`, `starts_at`/`ends_at`, `location`, `is_canceled`; index `(teacher, starts_at)`; `CheckConstraint(ends_at__gt=starts_at)`) e `Activity(BaseModel)` (`lesson` opcional CASCADE, `teacher` denormalizado, `title`, `description`, `starts_at`, `is_done`, `notified_at`/`external_event_id` reservados pra Fase 5/futuro, não expostos em serializer); dois índices em `Activity`: `(starts_at, notified_at)` e `(teacher, starts_at)`
- [x] `migrations/0001_initial.py` gerada via `makemigrations` (dependência automática em `lesson_plans` pela FK); `migrate` aplicado com sucesso nesta máquina
- [x] `services.py` — `create_lesson`/`update_lesson`/`list_lessons`, `create_activity`/`update_activity`; `_resolve_lesson_plan`/`_resolve_lesson` fazem o `.get(id=..., teacher=teacher)` que garante que `lesson_plan_id`/`lesson_id` de outro professor nunca resolve (mesma mensagem genérica pra "não existe" e "existe mas é de outro professor" — não vaza posse); cancelar aula e concluir atividade são só `update_*(is_canceled=True)`/`update_*(is_done=True)`, sem `@action` dedicada; nenhum import de `rest_framework`
- [x] `viewsets.py` — `LessonViewSet`/`ActivityViewSet`; `get_queryset()` filtrado por `teacher=request.user` nos dois (404, nunca 403, em recurso alheio); `LessonViewSet.list()` exige `starts_after`/`starts_before` via `LessonListQuerySerializer` (ausência ou formato inválido → `VALIDATION`/400); `ActivityViewSet.list()` sem filtro obrigatório (só lessons exige, conforme §6.1); exceções de referência cruzada viram `ValidationError({"lesson_plan_id": [...]})`/`{"lesson_id": [...]}`, nunca 403/404
- [x] `serializers.py` — leitura/criação/update separados; `validate()` compara `ends_at`/`starts_at` (usando o valor atual da instância como fallback num PATCH parcial) pra nunca deixar o `IntegrityError` da `CheckConstraint` estourar como 500
- [x] `admin.py`, `urls.py` (`lessons`/`activities` sob `/schedule/`)
- [x] `config/settings/base.py` — `"schedule"` em `INSTALLED_APPS` depois de `"lesson_plans"`; `config/urls.py` — `schedule.urls` incluído em `/api/v1/schedule/`; `pytest.ini` — `--cov=schedule`
- [x] Testes (`tests/factories.py`, `test_models.py`, `test_services.py`, `test_views.py`): isolamento 404 em lesson/activity de outro professor (retrieve/update/delete), rejeição de `lesson_plan_id`/`lesson_id` de outro professor na criação e no update (403/404 nunca — é `VALIDATION`), filtro obrigatório ausente (`starts_after`/`starts_before` separadamente) devolve 400, listagem respeita o período, listagem de activities não exige filtro, cancelar aula e concluir atividade via `PATCH`, `ends_at <= starts_at` na criação e no update parcial devolve `VALIDATION` (não 500)
- [x] `ruff check` limpo em `apps/backend`; `pytest --cov` (suíte inteira do repo, incluindo Fases 1-3) — **147 testes, 100% de cobertura** (mínimo exigido era 90% — regra 12 do CLAUDE.md), incluindo 100% em todos os módulos novos de `schedule`
- [x] Corrigido depois da implementação (revisão desta sessão, não pelo agente): `ActivityViewSet.get_queryset()` não tinha `order_by`, gerando `UnorderedObjectListWarning` do DRF — paginação de `Activity` podia repetir/pular itens entre páginas. Adicionado `.order_by("starts_at")`; suíte revalidada em 147/147 com o warning eliminado

**Decisões de implementação assumidas, sinalizadas (sem estar cobertas literalmente pela arquitetura)**
- [x] **Validação cross-teacher de `lesson_plan_id`/`lesson_id`** (a mais importante): não estava escrita na arquitetura, é a regra 8 do CLAUDE.md ("recurso de outro professor é 404, nunca 403") aplicada à FK opcional, não só ao recurso principal do endpoint — resolvida inteiramente em `services.py` via `.get(id=..., teacher=teacher)`, convertida em `VALIDATION`/400 na view (não 403/404, porque é erro de input da requisição, não de recurso identificado pela URL)
- [x] **`ActivityViewSet` mantém `GET` de detalhe** (`RetrieveModelMixin`), apesar de a tabela do §6.1 listar só `PATCH`/`DELETE` na linha de detalhe de activities (ao contrário da linha de lessons, que lista `GET PATCH DELETE` explicitamente) — confirmado com o usuário: tratado como omissão de digitação na tabela, não como contrato deliberado; `GET` mantido por consistência com `lessons`
- [x] `external_event_id` mantido com `null=True` (com `# noqa: DJ001`, regra do projeto contra `null=True` em `CharField`) por ser exatamente o que a arquitetura especifica e ter semântica real de "nunca sincronizado" — decisão registrada, não silenciada
- [x] `CheckConstraint(check=Q(...))` emite `RemovedInDjango60Warning` (Django 5.2 recomenda `condition=`) — mantido `check=` por ser a sintaxe literal do snippet da arquitetura; sem impacto funcional (a migration gerada já usa `condition=` internamente), só warning cosmético no stdout dos testes

- [x] Commit, push e [PR #7](https://github.com/analiciasouza/professores-ia-web/pull/7) (base `develop`) — mesclado

## Fase 5 — apps `wellbeing` + `notifications` (implementada, branch `feature/wellbeing-notifications`, [PR #8](https://github.com/analiciasouza/professores-ia-web/pull/8) — mesclada em `develop`)

**`apps/backend/wellbeing/`**
- [x] `models.py` — `WellbeingCategory(BaseModel)` (`name` único, `position`, `is_active`); `WellbeingModule(BaseModel)` (FK `category` com `on_delete=PROTECT` — apagar categoria com módulo vinculado deve falhar, não cascatear; `title`, `summary`, `body` markdown, `is_published`, `position`); `WellbeingMedia(BaseModel)` (FK `module` CASCADE, `kind` — IMAGE/PDF/VIDEO —, `file` `FileField` em `wellbeing/%Y/%m/`, sem caminho montado à mão — regra 11)
- [x] `migrations/0001_initial.py` gerada e aplicada
- [x] `services.py` — `list_categories`, `list_modules(is_admin=)` (professor não-admin só vê `is_published=True`), `create_module`, `update_module`, `add_media`, `remove_media` (`MediaNotFoundError` se `media_id` não pertence ao módulo); nenhum import de `rest_framework`
- [x] `viewsets.py` — `WellbeingCategoryViewSet` (só `GET`, autenticado); `WellbeingModuleViewSet` (`GET` autenticado, `POST`/`PATCH`/`DELETE` só `IsAdmin` via `get_permissions()`); sub-rotas `POST /wellbeing/modules/{id}/media/` e `DELETE /wellbeing/modules/{id}/media/{media_id}/` para upload/remoção de mídia
- [x] `serializers.py`, `admin.py`, `urls.py`

**`apps/backend/notifications/`**
- [x] `models.py` — `PushDevice(BaseModel)` (`user` FK CASCADE, `expo_token` único **globalmente** — não por usuário —, `platform` IOS/ANDROID, `is_active`); index `(user, is_active)`
- [x] `migrations/0001_initial.py` gerada e aplicada
- [x] `services.py` — `register_device` (`update_or_create` por `expo_token`, não por `user`+token — migra o token de dono quando o aparelho troca de professor, em vez de duplicar); `deactivate_device` (404 nunca 403, mesma lógica de `queryset-isolation` via `.get(user=...)`); `send_reminder` (envia a todos os dispositivos ativos do professor da atividade, desativa os que a Expo reporta `DeviceNotRegistered`); `scan_upcoming_activities` — varredura idempotente via `Activity.notified_at`, janela `WINDOW_START=25min`/`WINDOW_END=30min` (§4.6 — precisa ser ≥ intervalo do beat pra não abrir buraco se o beat atrasar)
- [x] `tasks.py` — task Celery ligada ao `CELERY_BEAT_SCHEDULE`
- [x] `viewsets.py`/`urls.py` — `POST`/`DELETE /notifications/devices/`

**`apps/backend/integrations/push/`**
- [x] `client.py` — fronteira única de rede com a Expo Push API (regra 2 do CLAUDE.md — nenhum outro domínio importa `httpx`/SDK de push diretamente); `send_push_messages` devolve `PushResult` por token, falha de transporte marca o lote inteiro como não aceito em vez de levantar exceção; `httpx` adicionado a `requirements/base.txt`

**Decisões de implementação assumidas, sinalizadas**
- [x] `send_reminder` devolve `True` se **pelo menos um** dispositivo aceitou o envio (semântica não especificada pela arquitetura) — suficiente para `scan_upcoming_activities` gravar `notified_at`; não faz sentido reenviar a um professor já notificado em outro aparelho
- [x] Upload de mídia como sub-rota dedicada (`/wellbeing/modules/{id}/media/...`), não serializer aninhado no `PATCH` do módulo — mesmo padrão já usado em `accounts` (`/institutions/{id}/memberships/`), evita serializer aninhado com múltiplos arquivos

- [x] `ruff check` limpo; `pytest --cov` — **58 testes** cobrindo `wellbeing`/`notifications`/`integrations/push`, **100% de cobertura** nos módulos novos
- [x] Commit `3de30bb`, push e [PR #8](https://github.com/analiciasouza/professores-ia-web/pull/8) (base `develop`) — mesclado

## Fase 6 — app `reports` (implementada, branch `feature/reports-summary`, [PR #9](https://github.com/analiciasouza/professores-ia-web/pull/9) — mesclada em `develop`)

**`apps/backend/reports/`** (sem models — só leitura, agrega `lesson_plans` e `accounts`)
- [x] `services.py` — `summary()`: `active_teachers` (professores com `role=TEACHER`, `is_active=True`), `lesson_plans_generated` (total de `LessonPlan`), `success_rate` (% `status=COMPLETED`, 1 casa decimal, `0.0` se total for zero); nenhum import de `rest_framework`
- [x] `views.py` — `SummaryView(APIView)` em `GET /reports/summary/`, restrito a `IsAdmin` (mesmo mecanismo de `/teachers/`/`/institutions/`); view só chama `summary()` e serializa
- [x] `serializers.py`, `admin.py` (vazio — sem model), `urls.py`
- [x] `config/settings/base.py` — `"reports"` em `INSTALLED_APPS`; `config/urls.py` — `/api/v1/reports/`; `pytest.ini` — `--cov=reports`

**Decisões de implementação assumidas, sinalizadas**
- [x] `APIView` em vez de `viewset`/router — endpoint único de leitura, sem CRUD de coleção, mesmo padrão de `accounts.views.MeView`/`core.views.HealthCheckView`
- [x] Acesso negado a não-admin devolve **403** (`FORBIDDEN`), não 404 — é rota admin-only, não recurso de propriedade de um professor (regra 8 do CLAUDE.md não se aplica aqui), confirmado com o padrão já usado em `/teachers/`

**Pendência de produto sinalizada, não decidida sozinho:** `docs/prd.md` §9 item 5 registra que os "três números exatos" do relatório deveriam ser confirmados pelo orientador/banca antes desta implementação. A implementação seguiu `architecture-web.md` §4.7 (fonte da verdade técnica quando os dois documentos divergem, por regra do próprio `prd.md`), mas a confirmação de produto continua em aberto — os três números podem mudar depois da entrega.

- [x] `ruff check` limpo; `pytest --cov` — **8 testes** novos, **100% de cobertura** em todos os módulos de `reports`; suíte inteira do repo em **213 testes passando**, sem regressão nas fases anteriores
- [x] Commit `caf83b4`, push e [PR #9](https://github.com/analiciasouza/professores-ia-web/pull/9) (base `develop`) — mesclada

## Frontend — painel administrativo (Fases 0–4 e o design do painel mesclados em `develop`; Fase 5 em andamento)

Numeração própria do frontend (Fase 0 a 5), independente das fases 1–6 do backend acima. Uma fase = uma branch `feature/*` a partir de `develop` = um PR. Cada fase só começa com a anterior mesclada. Toda fase termina com `biome ci`, `tsc --noEmit`, `bun run build` e `vitest run --coverage` (≥ 90% no código novo) verdes. Referência: `architecture-web-frontend.md` (§9–§12) e `architecture-web-backend-api.md` §6.1, `docs/frontend-engineering-guidelines.md`.

**Pré-requisitos (antes da Fase 0)**
- [x] PR da branch `feature/frontend-agents` (agente e skills de frontend) mesclado em `develop` — [PR #10](https://github.com/analiciasouza/iara-web/pull/10)
- [x] `architecture-web.md` §6.1 com as rotas de mídia de bem-estar (`/wellbeing/modules/{id}/media/`), que o backend já expõe
- [x] Backend rodando em `:8000` com um usuário admin (`python manage.py createsuperuser` já cria com `role=ADMIN`), para `gen:api` e teste manual

### Frontend Fase 0 — Setup inicial (concluída, branch `feature/frontend-setup`, [PR #11](https://github.com/analiciasouza/iara-web/pull/11) — mesclada em `develop`)
- [x] `bun install`; adicionados `@tanstack/react-query` 5.104, `@tanstack/react-table` 9.2 (API difere da v8), `react-hook-form` 7.89, `zod` 4.6, `@hookform/resolvers` 5.9; dev: `openapi-typescript` 7.13, `vitest` 5.0, `@vitest/coverage-v8`, `@testing-library/react` 16, `@testing-library/dom`, `@testing-library/user-event`, `@testing-library/jest-dom`, `jsdom`
- [x] Scripts `test` e `test:watch` no `package.json`; `vitest.config.ts` separado, com `jsdom` e limite de cobertura de 90% (fora `routeTree.gen.ts` e `types.gen.ts`)
- [x] Passo `bunx vitest run --coverage` no job `frontend` do `.github/workflows/ci.yml`, entre o typecheck e o build
- [x] TanStack Start em modo SPA, plugin `nitro` removido; decisão registrada em `architecture-web.md` §12.1
- [x] `.env.example` com `VITE_API_BASE_URL` (valor corrigido na Fase 1 para só o host, `http://localhost:8000`)
- [x] Conteúdo de exemplo do template removido (`about.tsx` apagado, `Header`/`Footer`/`index` limpos, placeholder do Dashboard)
- [x] `bun run gen:api` gerando `src/api/types.gen.ts`
- [x] `biome ci`, `tsc --noEmit` e `bun run build` verdes; `vitest` — 7 testes em 2 arquivos, 100% de cobertura
- [x] Docs atualizados: `architecture-web.md` §9, §12.1 e §14; `docs/ci-cd.md`; `docs/frontend-engineering-guidelines.md` (seção Testes e comandos)
- [x] Commit e push de `feature/frontend-setup`
- [x] `coverage` no `apps/frontend/.gitignore` (saída do `vitest --coverage` não entra em commit)
- [x] PR `feature/frontend-setup` → `develop` — [PR #11](https://github.com/analiciasouza/iara-web/pull/11), mesclado

**Histórico da branch:** as mensagens de dois commits de `feature/frontend-agents` foram reescritas para o padrão Conventional Commits, mas um merge posterior com a branch remota trouxe de volta os commits originais — `feature/frontend-setup` tem os dois históricos, com o mesmo conteúdo. Decisão: não reescrever de novo; os PRs de `feature/frontend-agents` e `feature/frontend-setup` devem ser mesclados com **squash and merge**, para o histórico duplicado não chegar à `develop`.

**Decisões:** SPA sem Nitro (token em `localStorage` não existe no servidor; build vira `dist/client/` estático — redirecionamento para `/_shell.html` adiado até a infraestrutura de produção); `dangerouslySetInnerHTML` do `__root.tsx` trocado por `public/theme-init.js`.

**Pendências sinalizadas na Fase 0 (não decididas sozinho):**
- [x] Fins de linha: `.gitattributes` na raiz com `* text=auto eol=lf` — o checkout sai em LF mesmo com `core.autocrlf=true` no Windows, e o Biome para de acusar CRLF (o índice já estava em LF; nenhum arquivo foi renormalizado)
- [x] `CLAUDE.md` atualizado: tabela de comandos sem "stack a adicionar" para o `vitest`; árvore do monorepo e "Estado atual" refletindo backend e `apps/ia` implementados e o frontend na Fase 0
- [ ] `router.test.tsx` usa `vi.mock("@tanstack/react-devtools")` (o pacote quebra fora do browser); alternativa é um alias global no `vitest.config.ts`

### Frontend Fase 1 — Camada de API, autenticação e Login (concluída, branch `feature/frontend-auth`, [PR #12](https://github.com/analiciasouza/iara-web/pull/12) — mesclada em `develop`)
- [x] `src/api/client.ts` — único ponto de HTTP, tipado por `types.gen.ts`, Bearer, `FormData` sem forçar `Content-Type`, envelope de erro traduzido para `ApiError` (`src/api/errors.ts`)
- [x] Prefixo `/api/v1` duplicado resolvido — decisão da usuária: `VITE_API_BASE_URL` é só o host e o `client.ts` usa os caminhos completos de `types.gen.ts`; `.env` local antigo terminado em `/api/v1` precisa ser trocado
- [x] `src/auth/storage.ts` (`localStorage`, logout sincronizado entre abas), `src/auth/refresh.ts` (fila: um único refresh para vários `401`), `src/auth/session.ts`, `src/auth/auth-context.tsx`
- [x] `src/api/auth.ts`, `src/api/query-keys.ts`, `src/api/query-client.ts` e `QueryClientProvider` no `__root.tsx`
- [x] Primitivos base no padrão shadcn (`button`, `input`, `label`, `form`) e `src/lib/form-errors.ts`
- [x] Rota `/login` (e-mail + senha, erro de `details` no campo); guarda `_authenticated.tsx` manda para `/login` sem sessão e recusa usuário com `role` diferente de `ADMIN`
- [x] Layout autenticado com navegação entre as telas e botão de sair (`POST /auth/logout/`); rotas placeholder `/teachers` e `/wellbeing` (decisão da usuária) até as Fases 3–4
- [x] `biome ci`, `tsc --noEmit`, `bun run build` e `vitest run --coverage` verdes no PR #12 — 87 testes, 99,68% das linhas e 99,41% dos branches
- [x] `architecture-web.md` dividido em 7 arquivos `architecture-web-*.md` (commit `68d1592`) — **regrediu depois**, ver [Pendências de documentação](#pendências-de-documentação)
- [x] PR `feature/frontend-auth` → `develop` — [PR #12](https://github.com/analiciasouza/iara-web/pull/12), mesclado

**Decisões de comportamento:** query não repete em 4xx e tenta até 2 vezes em rede/5xx; mutation nunca repete; refresh que falha por rede/5xx não encerra a sessão, só recusa 4xx encerra (`architecture-web-frontend.md` §12.3–§12.4).

### Frontend — Design do painel (concluída, branch `feature/frontend-design-skills`, [PR #13](https://github.com/analiciasouza/iara-web/pull/13) — mesclada em `develop`)
- [x] `docs/frontend-design-guidelines.md` e as skills de interface do agente `frontend` (`figma-to-code`, `design-tokens`, `ui-states`, `ui-accessibility`)
- [x] Skill `iara-ui` (`.claude/skills/iara-ui/`) — tokens, layout, componentes e as 4 telas, conferidos contra `types.gen.ts`
- [x] Docs alinhados a "quatro telas": `prd.md` §5, `architecture-web.md` §9.1/§11 e `CLAUDE.md`

**Decisões:** o nome do produto no painel é IARA; criar/editar professor em diálogo na própria `/teachers`, sem tela de perfil; categoria do módulo de bem-estar em select (trocada por botões de opção na Fase 4); sem tema escuro; rodapé com a marca CESMAC/CITEC. Pendências de design completas em `.claude/skills/iara-ui/references/screens.md`.

### Frontend Fase 2 — Dashboard (concluída, branch `feature/frontend-dashboard`, [PR #14](https://github.com/analiciasouza/iara-web/pull/14) — mesclada em `develop`)
- [x] `src/api/reports.ts` — `useReportSummary` (`GET /reports/summary/`)
- [x] Rota `/` com os três números (`active_teachers`, `lesson_plans_generated`, `success_rate`) em `StatCard`, estados de carregando e erro
- [x] Tokens do design em `src/styles.css` no lugar dos tokens do *template*; tema escuro, `ThemeToggle` e `theme-init.js` removidos (decisão da usuária: entra nesta fase)
- [x] `AdminLayout` (`Sidebar`, `Topbar`, `PageHeader`, `ContentCard`, `AppFooter`) no lugar do `AppHeader`; `/teachers` e `/wellbeing` seguem placeholder dentro do layout novo
- [x] `lucide-react` 1.52 como única biblioteca de ícones (decisão da usuária)
- [x] `tsc --noEmit` e `vitest run --coverage` verdes — 108 testes em 22 arquivos, 99,67% das linhas e 99,38% dos branches
- [x] `biome ci` e `bun run build` verdes no CI do PR — não rodam na máquina de desenvolvimento: o Device Guard da organização bloqueia `biome.exe` e o binding nativo usado pelo Vite
- [x] PR `feature/frontend-dashboard` → `develop` — [PR #14](https://github.com/analiciasouza/iara-web/pull/14), mesclado
- [ ] Conferência visual da tela contra o design — o dev server depende do mesmo binding bloqueado

**Pendências de design sinalizadas na Fase 2 (não decididas sozinho):**
- [ ] Valor provisório de `muted` em `styles.css` — o design não traz o valor exato; `foreground` e `input` foram confirmados no Figma na Fase 4
- [x] Contraste de `#0D9488` com branco (~3,7:1) — resolvido na Fase 5: `primary` escurecido para `#0f766e` (~5,5:1)
- [ ] SVG do logo CESMAC/CITEC — o rodapé usa o nome em texto; o logotipo IARA chegou na Fase 5 e só o Login o usa
- [ ] Nome do admin na `Topbar` — mantido da Fase 1, não está no design
- [ ] Rótulos, descrições e ícones dos três números — não desenhados; "Planos de aula gerados" conta todos os planos solicitados, inclusive pendentes e com falha
- [x] Login no `AuthLayout` do design (ilustração, logotipo e ícones nos campos) — feito na Fase 5

### Frontend Fase 3 — Professores (concluída, branch `feature/frontend-teachers`, [PR #16](https://github.com/analiciasouza/iara-web/pull/16) — mesclada em `develop`)
- [x] `src/api/teachers.ts` e `src/api/institutions.ts` — listar, criar, editar/desativar, vincular por e-mail; chaves `teacherList(params)` e `institutions` em `queryKeys`
- [x] Primitivos `dialog`, `alert-dialog`, `select` e `table` em `src/components/ui/`, sobre `@radix-ui/react-dialog` 1.2, `@radix-ui/react-alert-dialog` 1.1 e `@radix-ui/react-select` 2.3; `DataTable` (`@tanstack/react-table` 9, paginação no servidor), `ConfirmDestructiveDialog`, `FormActions`, `StatusNotice`
- [x] Rota `/teachers` — tabela paginada no servidor (página na URL, `?page=`), criar e editar em diálogo, desativar com confirmação, reativar pela edição, vínculo a instituição como ação de linha
- [x] Cadastro de instituição (`POST /institutions/`) dentro do diálogo de vínculo, como opção "Cadastrar nova instituição" (decisão da usuária)
- [x] `tsc --noEmit` e `vitest run --coverage` verdes — 183 testes em 32 arquivos, 99,79% das linhas e 99,22% dos branches; nenhum arquivo novo abaixo de 90%
- [x] `biome ci` e `bun run build` verdes no CI do PR #16 — não rodam na máquina de desenvolvimento (Device Guard); o primeiro CI falhou em três apontamentos de formatação do Biome, corrigidos no commit `style(frontend)` seguinte
- [ ] Conferência visual contra o design — a tela foi feita pela transcrição da skill `iara-ui`, sem abrir o frame (`docs/design/iara-design.pdf` não está no repositório)
- [x] `architecture-web-frontend.md` §9 e §10 com as dependências Radix e os arquivos novos
- [x] PR `feature/frontend-teachers` → `develop` — [PR #16](https://github.com/analiciasouza/iara-web/pull/16), mesclado (merge `4077b62`)

**Schema OpenAPI corrigido nesta branch** (ver [Pendências do backend](#pendências-do-backend)): `types.gen.ts` regenerado e `src/api/institutions.ts` sem contorno — o corpo do vínculo e o `id` da instituição criada vêm tipados do schema.

**Pendências sinalizadas na Fase 3 (não decididas sozinho):**
- [ ] `POST /teachers/` é idempotente por e-mail: e-mail já cadastrado devolve 201 com a conta antiga e a tela mostra "cadastrado" — decisão de backend/produto
- [ ] Rótulo "Salvar alterações" também no diálogo de cadastro, como em `screens.md` — confirmar
- [ ] Não desenhados, feitos no padrão do projeto: paginação ("Página X de Y", 20 por página), faixa de confirmação de sucesso acima da tabela, ícone da ação de vínculo, token `overlay` do diálogo
- [ ] Select de instituições limitado a 100 (teto de `page_size`, sem busca) e sem distinguir instituição inativa
- [ ] `?page=` além do total cai no estado de erro (404 do backend), não volta sozinha à página 1
- [ ] `testTimeout` de 20 s e `asyncUtilTimeout` de 10 s: a bateria passou a estourar o limite padrão de forma intermitente nesta máquina; alternativa é limitar workers

### Frontend Fase 4 — Bem-estar (implementada e ajustada ao Figma, branch `feature/frontend-wellbeing`, [PR #17](https://github.com/analiciasouza/iara-web/pull/17) — mesclada em `develop` em 13/10/2026)
A primeira versão saiu da transcrição da skill `iara-ui`; depois a usuária forneceu o Figma ("Modelo base p/ gerenciador web", frames "Contúdo", "adc conteudo", "editar", "Excluir conteúdo") e decidiu os ajustes abaixo. Detalhe visual em `.claude/skills/iara-ui/references/`.

- [x] `src/api/wellbeing.ts` — categorias, lista paginada e detalhe de módulo, criar, editar, excluir, enviar mídia (`multipart` só com `kind` e `file`) e remover mídia; chaves `wellbeingCategories`, `wellbeingModuleList(params)` e `wellbeingModuleDetail(id)` em `queryKeys`
- [x] Rota `/wellbeing` — "Lista de conteúdo" paginada no servidor (`?page=`), colunas Título / Categoria / Visibilidade / Ações, células com o rótulo em negrito antes do valor; botão "Cadastrar conteúdo" com o ícone `UserPlus` do frame; excluir em `ConfirmDestructiveDialog` "Deletar conteúdo". Título da página e item de menu seguem "Bem-estar"
- [x] Cadastro e edição em formulário dentro do cartão, no lugar da lista (`ModuleForm.tsx`; estado local da rota, sem rota nova; `ModuleDialog.tsx` removido). Depois de cadastrar, a tela fica no formulário em modo edição para liberar os anexos
- [x] Campos do formulário: Título, Resumo, Conteúdo (Markdown), Categoria em botões de opção (`ui/radio-group.tsx` sobre `@radix-ui/react-radio-group` 1.5, dependência nova), Visibilidade em select de pílula ("Publicado"/"Rascunho", cinza no cadastro e verde na edição) e Posição — Resumo, Conteúdo e Posição não estão no Figma e foram mantidos
- [x] Campo lavanda com rótulo visível acima como estilo único, nos primitivos `input`, `textarea` e gatilho do `select` — vale também para Login e Professores; o estilo "contorno" deixou de existir. O Figma põe o nome dentro do campo; o rótulo acima foi escolhido por acessibilidade
- [x] Anexo com envio direto: o upload começa ao escolher ou soltar o arquivo, sem "Tipo", "Legenda" nem botão; `kind` deduzido do MIME em `media-file.ts` (outro tipo é recusado com mensagem). Lista com ícone do tipo (`src/assets/`), nome do arquivo (último segmento da URL de `file`) e "Enviado dia dd/mm/aaaa"
- [x] Tokens confirmados no Figma em `src/styles.css`, com efeito no painel inteiro: `--foreground` `#1e1e1e`, `--destructive` `#e00808`, `--input` `#d3d3d3`, `--muted-foreground` `#8b8b8b`; novos `--secondary`, `--label`, `--text-field` e as duas sombras de campo (tabela em `tokens.md`)
- [x] Variantes novas: `select` (`field`, `filled-secondary`, `filled-primary`), `Label` (`field`, `option`), `Button` (`wide`, `icon-lg`), `FormActions` (`variant="page"`, além do `formId`); `getApiErrorSummary` em `lib/form-errors.ts`; `cn()` com `extendTailwindMerge` para as escalas novas
- [x] `tsc --noEmit` e `vitest run --coverage` verdes — 277 testes em 38 arquivos, 99,85% das linhas e 99,46% dos branches; arquivos novos e alterados em 100%, exceto `LinkInstitutionDialog.tsx` (96% de branches, lacuna anterior)
- [x] `biome ci` e `bun run build` da primeira versão verdes no CI do PR #17
- [x] `biome ci` e `bun run build` do ajuste ao Figma verdes no CI do PR #17 (não rodam localmente, Device Guard); o primeiro CI falhou em três apontamentos de formatação do Biome, corrigidos no commit `style(frontend)` seguinte
- [ ] Conferência da tela rodando no navegador contra os frames — a comparação foi feita pelo código e pelas imagens exportadas do Figma
- [x] `architecture-web-frontend.md` §9–§11 e a skill `iara-ui` (`tokens.md`, `components.md`, `screens.md`) atualizados; PR #17 mesclado em `develop`

**Pendências abertas na Fase 4 (não decididas sozinho):**
- [ ] Ícone de vídeo na lista de anexos: o Figma não tem; usa `Video` do lucide
- [ ] "Texto claro" `#fbfbfb` do Figma não aplicado; `--primary-foreground` segue `#ffffff`, a confirmar
- [x] Contraste abaixo do WCAG AA — resolvido na Fase 5: `input` `#858585` (3,4:1), `muted-foreground` `#6b6b6b` (5,3:1) e `primary` `#0f766e` (pílula verde a 5,0:1)
- [ ] Diferenças que restaram do frame: diálogo de exclusão sem o "×" e sem senha; linhas da tabela em 16px (frame ~14px; tabela compartilhada com Professores); "Cancelar" do rodapé em semibold
- [ ] Não desenhados, feitos no padrão do projeto: "Voltar para a lista" nos estados sem categoria/carregando/erro do formulário, confirmação "Remover anexo", estados vazio/carregando/erro, paginação e progresso do upload
- [x] Ícone `UserPlus` de "Cadastrar conteúdo" trocado por `Plus` na Fase 5
- [ ] Continuam da primeira versão: categorias limitadas às 100 primeiras (teto de `page_size`) e sem endpoint para criá-las pelo painel; excluir a única linha de uma página > 1 volta para a página anterior (o backend devolve 404 para página que deixou de existir)

### Frontend Fase 5 — Fechamento (em andamento, branch `chore/frontend-wrap-up`)
- [x] Teste manual ponta a ponta contra o backend local — Login, refresh expirado, Dashboard, Professores, Bem-estar (cadastro, anexos, edição, exclusão) e sair aprovados pela usuária em 23/10/2026. Ambiente: banco `iara` criado no Postgres 18 da porta 5432 (`.env` local ajustado), sem Redis (só o Celery usa); categorias de bem-estar criadas pelo Django admin, porque não há seed nem tela para isso
- [x] Aviso "Salve o conteúdo para adicionar anexos." no cadastro de conteúdo, no lugar da área de anexos (não desenhado; achado do teste manual: a área só aparece depois do primeiro salvamento)
- [x] Revisão de acessibilidade (foco, teclado, rótulos) e de textos em pt-BR, pelo código das 4 telas. Decidido pela usuária: título da aba "IARA — Painel administrativo"; "Cadastrar" no diálogo de cadastro de professor; "Excluir" no lugar de "Deletar"; `Plus` em "Cadastrar conteúdo"; tokens escurecidos para o WCAG AA (`tokens.md`)
- [x] Login no `AuthLayout` do Figma (frame "Login", node `1:2`): ilustração e logotipo em `src/assets/`, ícones nos campos, botão "Mostrar senha", token `text-auth-title`; `src/assets` fora do Biome (SVG exportado não é código). Conferido no navegador pela usuária: igual ao Figma
- [x] `apps/frontend/README.md` reescrito em pt-BR com o fluxo de dev; este TODO e o `CLAUDE.md` atualizados. `biome ci`, `tsc`, `vitest` (278 testes, 99,86% das linhas) e `bun run build` verdes localmente

## Pendências de documentação

- [ ] `docs/architecture/architecture-web.md` voltou a ser o documento inteiro (1224 linhas, acima do limite de 300) no merge `85bc98e` e convive com os 7 arquivos `architecture-web-*.md` — conteúdo duplicado. Restaurar o índice do commit `68d1592`, levando para os arquivos divididos o que o PR #13 mudou no documento único (§9.1, §10, §11)
- [ ] Nome da rota de layout: o código usa `_authenticated.tsx`; `architecture-web.md` §10 e a skill `iara-ui` (`references/layout.md`) dizem `_admin.tsx` — escolher um e corrigir o outro
- [ ] Branch remota `docs/todo-frontend-status` (2 commits, sem PR, 8 commits atrás de `develop`) — a reconstrução do TODO que ela trazia foi incorporada aqui; resta nela a troca das referências `professores-ia-web` → `iara-web` (`CLAUDE.md`, `README.md`, `base.py`, docs de arquitetura). Decidir se vira PR ou é apagada

## Pendências do backend

Itens de `apps/backend` e `apps/ia` que ficaram abertos nas fases 1–6 ou foram encontrados depois. Nenhum bloqueia o painel.

- [x] Arquivos de mídia enviados servidos em desenvolvimento (`config/settings/dev.py`, `config/urls.py`) e `apps/backend/requirements.txt` apontando para a base — [PR #15](https://github.com/analiciasouza/iara-web/pull/15), mesclado
- [ ] OpenAPI de `GET /schedule/lessons/` não declara os parâmetros `starts_after`/`starts_before`, embora `architecture-web.md` §6.2 os trate como obrigatórios — o `types.gen.ts` sai sem eles e o app mobile perde a tipagem desses filtros (encontrado na Frontend Fase 1)
- [ ] Revisar o texto do prompt `v1` em `apps/ia/src/ia/prompts.py` ao testar com o provedor real — não está especificado em nenhum documento de arquitetura (Fase 2). Acompanhado na Fase IA-4 de [`TODO-ia.md`](TODO-ia.md)
- [ ] Confirmar com orientador/banca os três números de `/reports/summary/` — implementados conforme `architecture-web.md` §4.7, mas `docs/prd.md` §9 ainda os trata como pendentes (Fase 6)
- [ ] Checklist do primeiro dia (`architecture-web.md` §17): os itens de `apps/backend`, `apps/ia` e Monorepo seguem desmarcados, embora implementados nas fases 1–6 — conferir item a item e marcar
- [x] Schema OpenAPI corrigido com `@extend_schema` (só documentação, sem mudar o runtime), na branch `feature/frontend-teachers`: corpo e resposta de `POST /institutions/{id}/memberships/` e de `POST /wellbeing/modules/{id}/media/`, e a resposta de `POST`/`PATCH` de `/teachers/`, `/institutions/` e `/wellbeing/modules/`, que declaravam o serializer de entrada; 12 testes novos em `core/tests/test_schema.py`; `types.gen.ts` regenerado
- [x] `ruff check` limpo e `pytest --cov` completo depois dessa correção — 225 testes passando, 96% de cobertura total, 100% em `accounts`/`wellbeing` alterados
- [ ] Mesmo defeito de schema (resposta declarada como o serializer de entrada) em `/lesson-plans/`, `/lesson-plans/{id}/retry/`, `/notifications/devices/`, `/schedule/activities/` e `/schedule/lessons/` — afeta a tipagem do app mobile; visto só no schema gerado
- [x] 500 (`INTERNAL_ERROR`) em vez de 404 em `DELETE /wellbeing/modules/{id}/media/{media_id}/` com `media_id` que não é UUID — reproduzido por HTTP e corrigido na branch `feature/frontend-wellbeing` (decisão da usuária). Causa: a regex da rota em `wellbeing/viewsets.py` aceita qualquer texto e `services.remove_media` só capturava `DoesNotExist`; agora captura também o `ValidationError` do Django e devolve `MediaNotFoundError` (404). Dois testes novos (service e view); `ruff check` limpo e `pytest --cov` completo — 227 testes passando, 100% de cobertura
- [ ] `prd.md` §4.4 fala em cadastrar professor com senha, mas `POST /teachers/` só aceita `name` e `email` — a usuária vai ajustar

## Pendências de projeto (não bloqueiam código — ver `docs/prd.md` §9)

- [ ] Confirmar se Postgres 16 será replicado nesta máquina ou se a divergência de versão maior (18.6 em uso) é aceita
- [ ] Provedor de LLM final — Qwen ou OpenAI (bake-off na semana 10) — impacta o prompt/pricing definitivos de `apps/ia`. Integração real e comparação em [`TODO-ia.md`](TODO-ia.md)
- [ ] Quais três números exatos do relatório (`reports` já implementado — ver [Pendências do backend](#pendências-do-backend))
- [ ] Infraestrutura de produção
