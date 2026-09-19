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

## Fase 3 — App `lesson_plans` (implementada, branch `feature/lesson-plans`, aguardando commit/PR)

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

**Pendente antes de fechar a fase:** commit, push da branch `feature/lesson-plans` e abertura do PR (base `develop`) — não foram feitos ainda, por não terem sido pedidos nesta rodada.

## Próximas fases (planejado, ainda não iniciado)

- [ ] **Fase 4 — `schedule`**: `Lesson`/`Activity`, listagem paginada com filtro obrigatório de período
- [ ] **Fase 5 — `wellbeing` + `notifications`**: categorias/módulos/mídia, `PushDevice`, varredura periódica idempotente de lembrete
- [ ] **Fase 6 — `reports`**: endpoint de leitura com os três números do dashboard
- [ ] **Frontend**: adaptar scaffold do `apps/frontend` às três telas travadas (Login, Dashboard, Professores, Bem-estar), `bun run gen:api` contra o schema real

## Pendências de projeto (não bloqueiam código — ver `docs/prd.md` §9)

- [ ] Confirmar se Postgres 16 será replicado nesta máquina ou se a divergência de versão maior (18.6 em uso) é aceita
- [ ] Provedor de LLM final — Qwen ou OpenAI (bake-off na semana 10) — impacta o prompt/pricing definitivos de `apps/ia`
- [ ] Quais três números exatos do relatório (antes de implementar `reports`)
- [ ] Infraestrutura de produção
