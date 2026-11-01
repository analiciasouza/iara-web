# CLAUDE.md

Guia operacional para trabalhar neste repositório. Para profundidade, ver:

- [`docs/prd.md`](docs/prd.md) — o quê o produto entrega, critérios de aceite, escopo do MVP; [`docs/prd-lesson-plan-feedback.md`](docs/prd-lesson-plan-feedback.md) e [`docs/prd-rag-lesson-plan.md`](docs/prd-rag-lesson-plan.md) complementam §4.1 com feedback, refinamento e RAG do plano
- [`docs/architecture/architecture-core.md`](docs/architecture/architecture-core.md) — peças do sistema, fluxos, contratos transversais, decisões e pendências
- [`docs/architecture/architecture-web.md`](docs/architecture/architecture-web.md) — interior deste monorepo: models, endpoints, camadas, convenções de código. É o índice: o conteúdo está dividido em `architecture-web-*.md`, com a numeração de seções (§) preservada
- [`docs/git-workflow.md`](docs/git-workflow.md) — fluxo de branches, commits e PR; regras do subagente `git` e dos comandos `/git` e `/pr`
- [`docs/ci-cd.md`](docs/ci-cd.md) — pipeline de CI (gate de PR com cobertura ≥ 90%) e releases (beta na `homolog`, estável na `main`)
- [`docs/documentation-guidelines.md`](docs/documentation-guidelines.md) — convenção de documentação; regras do subagente `docs`
- [`docs/backend-engineering-guidelines.md`](docs/backend-engineering-guidelines.md) — boas práticas de engenharia Python/Django; regras do subagente `backend`
- [`docs/frontend-engineering-guidelines.md`](docs/frontend-engineering-guidelines.md) — boas práticas de engenharia React/TanStack do painel; regras do subagente `frontend`
- [`docs/frontend-design-guidelines.md`](docs/frontend-design-guidelines.md) — design de UI do painel: Figma como fonte da verdade, tokens, estados de tela e acessibilidade; regras do subagente `frontend`
- [`docs/rag-engineering-guidelines.md`](docs/rag-engineering-guidelines.md) — regras de RAG com Agno e decisões pendentes; regras do subagente `rag`. O RAG alimenta a geração de planos, mas a implementação ainda não está liberada
- [`docs/claude-code-agents-guide.md`](docs/claude-code-agents-guide.md) — como criar subagente e skill novos no Claude Code para este projeto
- [`docs/cursor-agents-guide.md`](docs/cursor-agents-guide.md) — como criar rule, command e subagente novos no Cursor para este projeto

O time usa Claude Code e Cursor neste repositório. `AGENTS.md` (raiz) é o espelho deste arquivo no formato que o Cursor carrega nativamente — mesmas regras não negociáveis; mantenha os dois em sincronia quando uma mudar.

Este arquivo não repete o conteúdo dos documentos acima — ele resume o que muda o dia a dia de quem edita código aqui. Em caso de dúvida ou divergência, os documentos acima são a fonte da verdade; atualize-os junto com o código quando uma decisão mudar.

## O que é este projeto

MVP de TCC: plataforma para professores gerarem planos de aula com IA, acompanharem cronograma semanal e acessarem conteúdo de bem-estar, com um painel administrativo separado. Time de 2 devs júnior, prazo de 3 meses, sem base de usuários real durante o desenvolvimento.

**Dois repositórios.** Este (`professores-ia-web`) é o monorepo do backend + IA + painel web. O app mobile (Expo) vive em `professor-ia-mobile`, à parte, e só se conecta a este repo via schema OpenAPI gerado pelo backend — nunca assuma acesso a esse outro repositório.

## Estrutura do monorepo

```
apps/
├── backend/     # Django 5 + DRF — API e workers (web, worker, beat).
├── ia/          # pacote Python puro — fronteira com o LLM.
└── frontend/    # React 19 + TanStack Start (modo SPA) — painel administrativo.
docs/
├── architecture/
└── prd.md
```

**Estado atual:** o backend (`accounts`, `lesson_plans`, `schedule`, `wellbeing`, `notifications`, `reports`, `ai_providers`) e o pacote `apps/ia` estão implementados. `apps/frontend` tem o setup da Fase 0 (SPA sem Nitro, TanStack Query/Table, react-hook-form + zod, vitest com gate de cobertura, `types.gen.ts` gerado) a Fase 1 (camada de API, autenticação, Login e layout autenticado), a Fase 2 (tokens do design, `AdminLayout` e Dashboard), a Fase 3 (tela de Professores, com primitivos de dialog, select e tabela) e a Fase 4 (tela de Bem-estar, com upload de mídia), todas mescladas em `develop`. As sete telas do painel estão implementadas, e a Fase 5, de fechamento, está em andamento. A integração com a IA (provedor e modelo escolhidos pelo painel, na tela "Modelo de IA") tem as Fases IA-1 a IA-4 prontas e a primeira geração real feita; os testes restantes da Fase IA-5 seguem pendentes. Progresso detalhado em [`TODO-backend.md`](TODO-backend.md), [`TODO-frontend.md`](TODO-frontend.md) e [`TODO-ia.md`](TODO-ia.md).

## Regras não negociáveis

Estas quebram o sistema, o cronograma ou o contrato entre clientes se violadas — não são preferência de estilo:

1. **Views finas, toda regra em `services.py`.** `views.py`, `serializers.py` e `tasks.py` nunca contêm lógica de negócio; `services.py` nunca conhece `request`/`Response`/HTTP. (`architecture-web.md` §3.3)
2. **`apps/ia` é pacote Python puro, importado — não é serviço.** Nunca importa Django, nunca acessa banco, nunca é chamado por HTTP. O backend importa só a superfície pública (`ia.generate_lesson_plan`, exceções, schemas) — nunca `from openai import OpenAI` fora desse pacote. (`architecture-web.md` §8)
3. **`transaction.on_commit` em todo enfileiramento de task Celery.** Sem isso o worker busca o registro antes do commit e falha intermitentemente sob carga. (`architecture-web.md` §3.3, regra 4)
4. **`/api/v1/` desde o primeiro endpoint**, e o contrato nunca quebra depois de publicado — o app mobile instalado no celular do professor não é atualizável por nós. Breaking change só via nova versão de rota. (`architecture-core.md` §7.4)
5. **`AUTH_USER_MODEL` customizado (login por e-mail, UUID como PK) antes da primeira migration.** Mudar depois de existir dado é migração de produção. (`architecture-web.md` §4.2, §7.1/§7.3 do core)
6. **Cronograma é materializado, nunca `RRULE` calculada sob demanda.** Cada aula/atividade é uma linha no banco. (`architecture-core.md` §7.8)
7. **Notificação por varredura periódica idempotente (`notified_at`), nunca `apply_async(eta=...)` por atividade.** (`architecture-web.md` §4.6)
8. **Recurso de outro professor devolve 404, nunca 403.** Filtrar sempre no `get_queryset()`, não só na permission class. (`architecture-web.md` §6.3)
9. **TanStack Start não é backend.** Nunca usar *server functions*/Nitro para regra de negócio ou acesso a dado — tudo vive no Django. (`architecture-web.md` §12.1)
10. **Sem Docker.** Dependências de sistema (Postgres 16, Redis 7) são nativas; paridade dev/prod é garantida por CI e por este documento, não por imagem.
11. **Nenhum caminho de arquivo montado à mão** — sempre via API de storage do Django (`FileField`, `.url`), nunca string de caminho local. É o que permite trocar disco local por S3 sem tocar em código.
12. **Todo arquivo novo roda a bateria de testes completa antes de a tarefa ser considerada concluída, com cobertura mínima de 90% no código novo.** Cobertura abaixo disso não é decidida "aceitável" sozinha — sinalizar ao usuário e propor o teste que falta. (`backend-engineering-guidelines.md` §Testes, `frontend-engineering-guidelines.md` §Testes)

## Convenção de idioma e estilo de código (vale para todo código e documentação)

| O quê | Idioma |
|---|---|
| Todo o código (pastas, apps, models, campos, funções, variáveis, endpoints, componentes, branches) | Inglês |
| Rótulos de diagrama | Inglês |
| Comentários no código | Português (pt-BR) |
| Documentação do projeto (`docs/`, READMEs e demais `.md`) | Português (pt-BR) |
| Texto exibido ao usuário (labels, mensagens de erro da API, telas) | Português (pt-BR) |

Glossário de tradução fixa (não improvisar por arquivo) está em `architecture-web.md` §0.1 — ex.: professor → `teacher`, plano de aula → `lesson_plan`/`LessonPlan`, cronograma → `schedule`.

**Clean code e comentários.** Código segue os princípios de clean code (nomes claros, funções pequenas e coesas, sem duplicação). Comentários são precisos e necessários — explicam o "porquê" de uma decisão não óbvia, não o "o quê" (o próprio código já diz isso); evite comentário redundante ou óbvio.

**Limite de linhas em arquivos `.md`.** Todo arquivo `.md` tem no máximo 300 linhas, com exceção de documentos de tomada de decisão (ex.: ADRs, registros de decisão arquitetural), que podem ultrapassar esse limite por natureza. Se for necessário ultrapassar 300 linhas em qualquer outro `.md`, avise o usuário antes de seguir — não decida sozinho; prefira dividir o conteúdo em múltiplos arquivos.

## Contrato de erro e paginação (todo endpoint novo segue isto)

```json
{ "error": { "code": "VALIDATION", "message": "Dados inválidos.", "details": { "title": ["Campo obrigatório."] } } }
```

Códigos: `VALIDATION` (400), `UNAUTHENTICATED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `RATE_LIMITED` (429), `INTERNAL_ERROR` (500). Toda listagem é paginada (`DEFAULT_PAGINATION_CLASS` global). Ver `architecture-web.md` §5–§6.

## Ambiente de desenvolvimento

Sem Docker — Postgres 16 e Redis 7 nativos, mesma versão maior nas duas máquinas.

```bash
# backend (uma vez)
python -m venv .venv && source .venv/bin/activate
pip install -r apps/backend/requirements/dev.txt
pip install -e apps/ia

# frontend (uma vez)
cd apps/frontend && bun install

# rodar (dois terminais)
cd apps/backend && honcho -f Procfile.dev start   # web :8000, worker, beat
cd apps/frontend && bun run dev                    # :3000
```

**O `worker` do Celery não recarrega código.** Depois de alterar `tasks.py`, `services.py` ou qualquer coisa em `apps/ia`, reinicie o worker manualmente — é o erro nº 1 de quem vem de Docker Compose.

**Toda dependência Python é instalada dentro do `.venv`, nunca no Python do sistema.** Antes de qualquer `pip install`, confirmar que o `.venv` do projeto está ativo (`source .venv/bin/activate`) — nunca `sudo pip install`, nunca instalar pacote Python fora do venv "só para testar rápido". Isso vale também para o Claude Code: qualquer comando `pip install` rodado por ele deve ativar o `.venv` primeiro.

## Comandos

| Onde | Lint | Testes | Outros |
|---|---|---|---|
| `apps/backend` | `ruff` | `pytest --cov` (mín. 90% no código novo — regra 12) | `python manage.py migrate` |
| `apps/ia` | `ruff` | `pytest --cov` (sem Django, sem banco, sem rede; mín. 90% no código novo) | — |
| `apps/frontend` | `biome ci` | `vitest run --coverage` (mín. 90% no código novo) | `tsc --noEmit` · `bun run build` · `bun run gen:api` (regenera `src/api/types.gen.ts`) |

`routeTree.gen.ts` e `types.gen.ts` são **gerados e commitados** — nunca editar à mão.

## Escopo do painel web — travado

Sete telas, nenhuma nova sem tirar outra: **Login**, **Dashboard** (3 números de `/reports/summary/`), **Relatórios** (`/reports`), **Professores**, **Instituições** (`/institutions`), **Bem-estar** e **Modelo de IA** (`/ai-models`). Relatórios, Instituições e Modelo de IA foram decisão da usuária em 25/10/2026. Ver `docs/prd.md` §5 e `architecture-web.md` §11. Não construir componentes do zero — usar primitivos acessíveis prontos (padrão Radix/shadcn) estilizados com Tailwind.

## Pendências abertas (não bloqueiam código, mas afetam decisões)

Provedor de LLM (Qwen vs. OpenAI — resolvido via variáveis de ambiente, sem impacto de código), infraestrutura de produção, provedor de e-mail do convite e da recuperação de senha (SMTP via variáveis de ambiente, sem impacto de código), publicação em loja de app, quais três números exatos do relatório. Lista completa com prazos em `docs/prd.md` §9 e `architecture-core.md` §11.

## Ao adicionar funcionalidade nova

1. Confira se já está descrita em `docs/prd.md` (o quê) e nos dois `architecture-*.md` (como). Se a peça não existe em nenhum dos três, é escopo novo — sinalize antes de implementar, não decida sozinho.
2. Endpoint novo nasce com `IsAuthenticated` por padrão — abrir acesso é explícito.
3. Toda integração externa (LLM, push, storage, e-mail) fica atrás de uma fronteira de código dedicada (`apps/ia`, `integrations/push/`, storage e e-mail backend do Django) — nenhum domínio importa SDK de fornecedor diretamente.
