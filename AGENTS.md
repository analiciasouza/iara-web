# AGENTS.md

Equivalente deste `CLAUDE.md` para o Cursor — mesmo repositório, mesma regra, no formato que o Cursor carrega automaticamente na raiz do projeto (sem frontmatter). Se este arquivo e `CLAUDE.md` divergirem em algum ponto, é bug de sincronização — corrija os dois, nunca escolha um lado.

## Leia primeiro

`CLAUDE.md` por completo, antes de qualquer tarefa — é a fonte de verdade operacional deste repositório (estrutura do monorepo, convenção de idioma, comandos de lint/teste, escopo travado do painel web). Este arquivo só repete o que precisa sobreviver mesmo que `CLAUDE.md` não seja aberto.

## Regras não negociáveis (resumo — detalhe em `CLAUDE.md`)

1. Views finas; toda regra de negócio em `services.py`, nunca em `views.py`/`serializers.py`/`tasks.py`.
2. `apps/ia` é pacote Python puro — nunca importa Django, nunca acessa banco, nunca é chamado por HTTP.
3. `transaction.on_commit` em todo enfileiramento de task Celery.
4. `/api/v1/` desde o primeiro endpoint; o contrato nunca quebra depois de publicado (o app mobile não é atualizável por nós).
5. `AUTH_USER_MODEL` customizado (e-mail, UUID) já existe — mudar isso agora é migração de produção.
6. Cronograma é materializado (uma linha por aula/atividade) — nunca `RRULE` calculada sob demanda.
7. Notificação por varredura periódica idempotente (`notified_at`) — nunca `apply_async(eta=...)` por atividade.
8. Recurso de outro professor devolve 404, nunca 403 — filtrar sempre em `get_queryset()`.
9. TanStack Start não é backend — nenhuma *server function*/Nitro com regra de negócio ou acesso a dado.
10. Sem Docker — Postgres 16 e Redis 7 nativos, paridade garantida por CI, não por imagem.
11. Nenhum caminho de arquivo montado à mão — sempre via API de storage do Django (`FileField`, `.url`).
12. Todo arquivo novo roda a bateria de testes completa, cobertura ≥ 90% no código novo, antes de a tarefa ser dada como concluída.

## Escopo do painel web — travado

Sete telas, nenhuma nova sem tirar outra: **Login**, **Dashboard** (3 números de `/reports/summary/`), **Relatórios** (`/reports`), **Professores**, **Instituições** (`/institutions`), **Bem-estar** e **Configurações** (`/settings`, com a seção Modelo de IA) — Relatórios, Instituições e Modelo de IA por decisão da usuária em 25/10/2026; em 01/11/2026 Modelo de IA virou seção de Configurações. Detalhe em `CLAUDE.md` e `docs/prd.md` §5.

## Mapa de documentação

Mesmo índice de `CLAUDE.md`: `docs/prd.md` (o quê o produto entrega), `docs/architecture/*.md` (como o sistema é feito), `docs/git-workflow.md`, `docs/*-engineering-guidelines.md`, `docs/documentation-guidelines.md`. Para o mecanismo específico do Cursor (`.cursor/rules`, `.cursor/commands`, `.cursor/agents`), ver [`docs/cursor-agents-guide.md`](docs/cursor-agents-guide.md).

## Idioma

Código (pastas, models, funções, endpoints) em inglês; documentação, comentário de código e texto exibido ao usuário em pt-BR. Glossário de tradução fixo em `docs/architecture/architecture-web.md` §0.1 — ver `CLAUDE.md`.
