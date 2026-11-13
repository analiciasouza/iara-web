# TODO — backend (`apps/backend`)

Checklist de progresso do backend Django, em ordem cronológica. Vai sendo atualizado a cada fase — ver `docs/prd.md` e `docs/architecture/architecture-web.md` para o detalhamento de cada item. O painel web fica em [`TODO-frontend.md`](TODO-frontend.md) e a integração real com o LLM em [`TODO-ia.md`](TODO-ia.md).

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
- [x] `services.py` — `register_device` (`update_or_create` por `expo_token`, não por `user`+token — migra o token de dono quando o aparelho troca de professor, em vez de duplicar); `deactivate_device` (404 nunca 403, mesma lógica de `queryset-isolation` via `.get(user=...)`); `send_reminder` (envia a todos os dispositivos ativos do professor da atividade, desativa os que a Expo reporta `DeviceNotRegistered`); `scan_upcoming_activities` — varredura idempotente via `Activity.notified_at`, originalmente por janela fixa de 25–30 min; substituída por `remind_at` (ver [Antecedência configurável do lembrete](#antecedência-configurável-do-lembrete-branch-featureconfigurable-reminder-lead))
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

## Link externo nos módulos de bem-estar

Implementado na branch `feature/wellbeing-external-link`, [PR #27](https://github.com/analiciasouza/iara-web/pull/27) — em revisão. Decidido pela usuária em 25/10/2026: um link público opcional por módulo (ex.: vídeo do YouTube), com título próprio. Lado do painel em [`TODO-frontend.md`](TODO-frontend.md#link-externo-nos-módulos-de-bem-estar).

- [x] `WellbeingModule` ganha `link_url` (`URLField`, 500) e `link_title` (200), os dois opcionais; migration `0003_module_external_link`
- [x] Campos do próprio módulo, não item de `media` — um `kind` novo em `media` quebraria o app mobile já instalado (regra 4 do `CLAUDE.md`)
- [x] `services.validate_external_link`, chamado por `create_module` e `update_module`: URL e título preenchidos ou vazios juntos; só `https`; recusa `localhost`, `.localhost`/`.local`/`.internal` e IP não público (privado, loopback, link-local, reservado, multicast, inclusive IPv4 dentro de IPv6). Só sintático, sem resolver DNS. No `PATCH`, o campo que não veio vale o gravado
- [x] `viewsets.py` traduz `InvalidExternalLinkError` em `VALIDATION` no campo certo; serializers expõem os dois campos com `help_text`; `WellbeingModuleAdminForm` reaplica a regra no Django admin
- [x] Contrato só ampliado, sem quebra — teste em `core/tests/test_schema.py`; `types.gen.ts` regenerado
- [x] 23 testes em `wellbeing/tests/test_external_link.py`; `ruff check` limpo, `makemigrations --check` sem pendência e `pytest --cov` completo — 523 testes, 97% no total, 100% nos arquivos alterados de `wellbeing`
- [x] `prd.md` (bem-estar e tela), `architecture-web-backend-domains-support.md` §4.5 e `architecture-web-backend-api.md` atualizados no mesmo commit
- [ ] PR #27 mesclado em `develop`

## Editar, desativar e excluir instituição (branch `feature/institutions-page`)

Decisão da usuária (25/10/2026): desativar é reversível e não afeta os professores já vinculados, que seguem usando o app; bloquear o acesso continua sendo "Desativar professor". Excluir só sem vínculo.

- [x] `PATCH /institutions/{id}/` (`name`, `is_active`) e `DELETE /institutions/{id}/`; `services.update_institution` e `services.delete_institution`
- [x] Excluir com professor vinculado → `VALIDATION` em `details.memberships` ("… Desative-a."), checado antes do `PROTECT` do banco
- [x] Vínculo novo em instituição inativa → `VALIDATION` em `details.institution`, antes de criar a conta do professor
- [x] Testes em `accounts/tests/test_views.py`; `types.gen.ts` regenerado. Contrato só ampliado

## Relatórios do painel (branch `feature/reports-page`)

Decisão da usuária (25/10/2026), revendo o "três números, sem tela" do PRD: relatórios de planos de aula e de uso por professor, filtro de período e instituição e exportação em CSV e Excel, sem gráfico.

- [x] `GET /reports/lesson-plans/` e `/reports/teachers/` (paginado), com `?start_date=&end_date=&institution=` validado por `ReportFilterSerializer`
- [x] `GET /reports/lesson-plans/export/` e `/reports/teachers/export/` em CSV (`;`, vírgula decimal, BOM) ou XLSX (`?file_type=xlsx`, `openpyxl` em `requirements/base.txt`), com proteção contra fórmula e nome datado no `Content-Disposition`; `CORS_EXPOSE_HEADERS` libera o cabeçalho para o painel
- [x] Testes em `reports/tests/test_panel_reports.py`; `types.gen.ts` regenerado. Contrato só ampliado

## Página web de definir senha (branch `feature/password-web-page`)

Decisão da usuária (25/10/2026): o link do e-mail de convite e de recuperação abre uma página web do backend em vez de `iara://`, que o Gmail não deixa clicável.

- [x] `GET/POST /password/new/?uid=&token=` (`accounts/pages.py`, `forms.py`, template `password_set.html` com o logotipo embutido): formulário com confirmação, erros da política no campo, estado "link inválido ou expirado" e "senha definida"
- [x] `services.password_link_user` confere o link sem gastar o token; `confirm_password_reset` passa a usá-lo
- [x] `PASSWORD_RESET_URL` padrão aponta para a página; textos dos dois e-mails ajustados ("no celular ou no computador")
- [x] Testes em `accounts/tests/test_password_page.py` (CSRF, uso único, cabeçalhos, erros)
- [ ] Produção: `PASSWORD_RESET_URL` com o domínio público da API em `https`
- [ ] App mobile: a tela "Nova senha" aberta por `iara://` deixa de ser usada pelo e-mail — fora deste repositório

## Capa e limites de upload no bem-estar (branch `feature/wellbeing-cover-upload`)

Decidido em 01/11/2026, a pedido da usuária. Lado do painel em [`TODO-frontend.md`](TODO-frontend.md#capa-e-upload-do-bem-estar-branch-featurewellbeing-cover-upload).

- [x] `WellbeingModule.cover` (`FileField` opcional); migration `0004_module_cover`
- [x] `POST`/`DELETE /wellbeing/modules/{id}/cover/` (só admin): `services.set_cover` aceita JPEG/PNG/WebP até 5 MB e apaga a capa anterior do storage; `services.remove_cover` apaga o arquivo
- [x] `services.add_media` confere o `content_type` contra o `kind` e o limite por tipo (imagem 10 MB, PDF 50 MB, vídeo 500 MB); recusa vira `VALIDATION` em `file`
- [x] `cover` na leitura do módulo (`null` sem capa): contrato só ampliado; `types.gen.ts` regenerado
- [x] Testes de service e de view; `ruff check` limpo, `makemigrations --check` sem pendência e `pytest --cov` completo — 634 testes, 100%
- [ ] App mobile (`professor-ia-mobile`): exibir a capa no card e deixar o card inteiro clicável

## Feedback e versões do plano (branch `feature/lesson-plan-feedback`)

Decisão da usuária em 06/11/2026 (decisão 29, substitui a 28). Produto em [`docs/prd-lesson-plan-feedback.md`](docs/prd-lesson-plan-feedback.md).

- [x] `LessonPlanGeneration` e `LessonPlan.approved_generation`; migrations `0002_lesson_plan_generation` e `0003_backfill_first_generation` (versão 1 de todo plano existente)
- [x] `POST /lesson-plans/{id}/feedback/` (`APPROVE`/`REJECT`/`REFINE`) com `services.submit_feedback`; `current_generation` e `approved_generation` na leitura do plano
- [x] `LESSON_PLAN_MAX_REGENERATIONS` (padrão 5) em settings e `.env.example`; `REJECT`/`REFINE` gastam a cota de `lesson_plan_generation`
- [x] `services.build_prompt` e `prompt_sent` gravado em cada versão
- [ ] `bun run gen:api` para o `types.gen.ts` acompanhar o schema
- [ ] App mobile (`professor-ia-mobile`): botões Ok, Não e Detalhar

## Antecedência configurável do lembrete (branch `feature/configurable-reminder-lead`)

Pedido do cliente, aprovado pela usuária em 10/11/2026: exame periódico ocupacional (NR-7) cadastrado pelo professor como atividade comum, com lembrete dias antes. Calendário vacinal fica só como conteúdo de bem-estar, sem código.

- [x] `ReminderLead` (30 min, 1 h, 1 dia, 3 dias, 7 dias) e `Activity.reminder_lead_minutes` (padrão 30); `remind_at` materializado em `Activity.save()`; índice `(remind_at, notified_at)`; migration `0004_activity_reminder_lead` com preenchimento das atividades existentes
- [x] Varredura por `remind_at <= now < starts_at`, sem janela fixa; atividade criada em cima da hora é lembrada na varredura seguinte
- [x] `update_activity` zera `notified_at` quando `remind_at` muda — corrige atividade já avisada e remarcada que nunca era lembrada de novo
- [x] `reminder_lead_minutes` nos serializers de atividade; `ReminderLeadMinutesEnum` fixado em `ENUM_NAME_OVERRIDES`; `types.gen.ts` regenerado
- [x] `ruff check` limpo e `pytest --cov` completo — 674 testes passando, 100% de cobertura
- [ ] App mobile: seletor de antecedência (ver `TODO.md` do `iara-mobile`)
- [ ] Conteúdo "Calendário vacinal do trabalhador" (fonte SBIm) cadastrado pela tela Bem-estar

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
