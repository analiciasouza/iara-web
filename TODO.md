# TODO — `professores-ia-web`

Checklist de progresso da implementação, em ordem cronológica. Vai sendo atualizado a cada fase — ver `docs/prd.md` e `docs/architecture/architecture-web.md` para o detalhamento de cada item.

## Fase 1 — Setup do projeto Django + `accounts` (concluída)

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
- [x] Commit `45f6899` — `feat(backend): scaffold Django project with custom user model`
- [x] Push para `origin` e PR aberto: base `develop` ← head `feature/backend-project-setup-accounts` — [PR #2](https://github.com/analiciasouza/professores-ia-web/pull/2)

## Próximas fases (planejado, ainda não iniciado)

- [ ] **Fase 2 — `apps/ia`**: pacote Python puro (client OpenAI-compatível, prompts versionados, schemas Pydantic, validação/reparo, tabela de custo)
- [ ] **Fase 3 — `lesson_plans`**: model `LessonPlan`, fila de geração assíncrona (`transaction.on_commit` + Celery), retry, throttle de 20/dia
- [ ] **Fase 4 — `schedule`**: `Lesson`/`Activity`, listagem paginada com filtro obrigatório de período
- [ ] **Fase 5 — `wellbeing` + `notifications`**: categorias/módulos/mídia, `PushDevice`, varredura periódica idempotente de lembrete
- [ ] **Fase 6 — `reports`**: endpoint de leitura com os três números do dashboard
- [ ] **Frontend**: adaptar scaffold do `apps/frontend` às três telas travadas (Login, Dashboard, Professores, Bem-estar), `bun run gen:api` contra o schema real

## Pendências de projeto (não bloqueiam código — ver `docs/prd.md` §9)

- [ ] Confirmar se Postgres 16 será replicado nesta máquina ou se a divergência de versão maior (18.6 em uso) é aceita
- [ ] Provedor de LLM final — Qwen ou OpenAI (bake-off na semana 10)
- [ ] Quais três números exatos do relatório (antes de implementar `reports`)
- [ ] Infraestrutura de produção
