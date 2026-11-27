# Arquitetura web — monorepo: ambiente, CI, migrations, testes, checklist e pendências (§13–§18)

Parte de [`architecture-web.md`](architecture-web.md), que traz o índice, o escopo e a convenção de idioma. A numeração das seções (§) é a do documento único original, para que as referências `architecture-web.md §N` continuem valendo.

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
- [x] `@tanstack/react-query` instalado e provider montado
- [x] `bun run gen:api` gerando `src/api/types.gen.ts`
- [x] `client.ts` com Bearer, tradução de erro e fila de refresh
- [x] Rota `/login` autenticando contra o backend local
- [x] `biome ci` limpo
- [x] Vitest + Testing Library instalados e `vitest run --coverage` verde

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
