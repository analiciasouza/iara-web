# Guia — criar rules, commands e subagentes no Cursor

Como estruturar `.cursor/` neste projeto. Baseado na documentação oficial ([rules](https://cursor.com/docs/context/rules), [subagents](https://cursor.com/docs/context/subagents), [commands](https://docs.cursor.com/en/agent/chat/commands)), lida em outubro de 2026. Este documento ensina o mecanismo geral; os rules, commands e agents já existentes em `.cursor/` são o exemplo de referência — não repita a regra deles aqui, veja o arquivo real.

O time usa dois assistentes neste repositório — Claude Code (`.claude/`, ver [`docs/claude-code-agents-guide.md`](claude-code-agents-guide.md)) e Cursor (`.cursor/`, este guia). Os dois correm em cima da **mesma fonte de verdade** (`CLAUDE.md`, `docs/*.md`): nenhum arquivo em `.cursor/` duplica uma regra já escrita para o Claude — ele aponta para o mesmo lugar. Ao criar algo novo num assistente, replique no outro (§6).

## 1. Modelo mental

Quatro peças, com o mesmo papel que têm no Claude Code — só o mecanismo de carregamento muda:

| Peça Cursor | Equivalente Claude Code | O que é | Quando carrega |
|---|---|---|---|
| `AGENTS.md` (raiz) | `CLAUDE.md` | **Fato essencial** — regra que não pode falhar | Sempre, sem precisar de frontmatter nem menção — o Cursor lê a raiz do projeto sozinho |
| `docs/*.md` | (mesmo arquivo) | **Fato detalhado** — arquitetura, PRD, guidelines | Sob demanda, quando `AGENTS.md`/`CLAUDE.md` ou uma rule apontam para lá |
| Rule (`.cursor/rules/<nome>.mdc`) | Skill com `user-invocable: false` | **Procedimento** de referência, de carregamento automático por tipo de regra | Sempre (`alwaysApply`), por arquivo tocado (`globs`) ou quando o Agent julga relevante (`description`) |
| Command (`.cursor/commands/<nome>.md`) | Skill com `context: fork` + `disable-model-invocation: true` | **Ação** disparada pelo usuário, sem decisão automática do modelo | Só quando o usuário digita `/<nome>` no chat |
| Subagente (`.cursor/agents/<nome>.md`) | Subagente (`.claude/agents/<nome>.md`) | **Contexto isolado** — persona com prompt próprio, delegável | Por nome explícito (`/<nome>`), por linguagem natural, ou automaticamente pelo Agent |

## 2. Onde cada arquivo mora

| Tipo | Caminho | Escopo |
|---|---|---|
| Contexto raiz automático | `AGENTS.md` (raiz do projeto) | Só este repositório — Cursor carrega sozinho, sem frontmatter |
| Rule do projeto | `.cursor/rules/<nome>.mdc` | Só este repositório (versionado) |
| Rule pessoal | `~/.cursor/rules/` | Todos os seus projetos |
| Command do projeto | `.cursor/commands/<nome>.md` | Só este repositório |
| Command pessoal | `~/.cursor/commands/<nome>.md` | Todos os seus projetos |
| Subagente do projeto | `.cursor/agents/<nome>.md` | Só este repositório |
| Subagente pessoal | `~/.cursor/agents/<nome>.md` | Todos os seus projetos |

**`.cursorrules` (legado) nunca é usado neste projeto** — ele é silenciosamente ignorado no modo Agent do Cursor. O formato atual é sempre `.cursor/rules/*.mdc`.

## 3. `AGENTS.md` — o equivalente do `CLAUDE.md`

`AGENTS.md` na raiz é a convenção aberta (também usada por outras ferramentas) para contexto automático sem frontmatter — o Cursor a lê sozinho, igual o Claude Code lê `CLAUDE.md`. Neste repositório, `AGENTS.md` ([ver arquivo](../AGENTS.md)) resume as regras não negociáveis de `CLAUDE.md` e aponta para o mesmo índice de `docs/*.md` — nunca redige uma regra nova, só espelha. Se um documento fonte mudar uma regra não negociável, atualize `CLAUDE.md` **e** `AGENTS.md` juntos.

Cursor também suporta `AGENTS.md` aninhado em subpastas (combinado com o da raiz, mais específico vencendo) — não usamos isso aqui; um único `AGENTS.md` na raiz é suficiente para o tamanho deste monorepo.

## 4. Anatomia de uma rule

Arquivo `.mdc` (Markdown + frontmatter YAML). Um `.md` solto em `.cursor/rules/` é ignorado — precisa da extensão `.mdc` e do frontmatter.

| Campo | Descrição |
|---|---|
| `description` | O que a rule cobre — decide se o Agent julga relevante (tipo "Apply Intelligently") |
| `globs` | Padrão de caminho (`apps/backend/**`) que auto-anexa a rule quando um arquivo que bate é tocado |
| `alwaysApply` | `true` = carrega em toda sessão, ignora `globs` e `description` |

A combinação dos três campos define o tipo:

| Tipo | `alwaysApply` | `globs` | `description` | Gatilho |
|---|---|---|---|---|
| Always Apply | `true` | — | — | Toda sessão |
| Apply to Specific Files | `false` | preenchido | opcional | Arquivo tocado bate o glob |
| Apply Intelligently | `false` | vazio | obrigatório | Agent decide que é relevante |
| Apply Manually | `false` | vazio | vazio | Usuário `@menciona` a rule |

```yaml
---
description: Passo a passo para endpoint novo em Django (view fina, regra em services.py)
globs: apps/backend/**
alwaysApply: false
---

Guia completo: `.claude/skills/django-service-layer/SKILL.md` — mesmo procedimento vale
para Cursor e Claude Code. Fonte: `docs/architecture/architecture-web.md` §3.2–§3.3.
```

Rules podem ficar em subpastas de `.cursor/rules/` para organização; não usamos isso aqui — todas ficam direto na raiz de `.cursor/rules/`.

## 5. Anatomia de um command

Arquivo `.cursor/commands/<nome>.md`, Markdown puro — **sem frontmatter**. O nome do arquivo vira o comando (`/<nome>`). Recurso em beta; sintaxe pode mudar.

```markdown
Rode o seguinte fluxo neste repositório:

1. `git add -A`
2. Commit em Conventional Commits
3. `git push`
```

Diferente da skill de ação do Claude Code, o command do Cursor não tem campo para restringir ferramenta, forçar fork ou impedir invocação automática pelo modelo — é texto simples injetado no chat quando o usuário digita `/<nome>`.

## 6. Anatomia de um subagente

Arquivo `.cursor/agents/<nome>.md`, frontmatter YAML + corpo em Markdown (o prompt).

| Campo | Obrigatório | Padrão | Descrição |
|---|---|---|---|
| `name` | Não | nome do arquivo | Minúsculas com hífen |
| `description` | Não | — | Quando o Agent delega a este subagente — é o que decide o roteamento automático |
| `model` | Não | `inherit` | `inherit` ou um modelo específico |
| `readonly` | Não | `false` | `true` restringe a permissão de escrita |
| `is_background` | Não | `false` | `true` roda assíncrono, sem bloquear o agente pai |

```yaml
---
name: backend
description: Engenheiro Django/DRF/Celery deste projeto — endpoint, service, model, task.
model: inherit
---

Você é o subagente `backend`...
```

Invocação: explícita (`/backend faça X`), por linguagem natural ("use o subagente backend para..."), ou automática (o Agent principal decide delegar, com mais força se a `description` tiver algo como "use proativamente").

## 7. Convenção deste repositório — apontar, não duplicar

Cada rule e subagente em `.cursor/` é um **espelho fino** do que já existe em `.claude/`: a `description` é reaproveitada, mas o corpo não copia o passo a passo inteiro — ele aponta para o arquivo `.claude/skills/<nome>/SKILL.md` ou `.claude/agents/<nome>.md` equivalente, que continua sendo a única fonte do procedimento. O que **não** é duplicação, e por isso fica inline nos dois lados: regra de segurança curta ("nunca commitar em `main`"), porque precisa sobreviver mesmo que o outro arquivo não seja lido.

Isso significa que `.claude/` continua sendo o lugar onde se escreve o procedimento quando ele muda — `.cursor/` nunca é editado primeiro.

## 8. Receita para criar algo novo neste repositório

1. Já existe o equivalente em `.claude/`? Se não, é escopo novo em ambos — pare e confirme com o usuário antes de criar os dois lados (mesma regra do `claude-code-agents-guide.md` §8).
2. Para skill de referência (`user-invocable: false`) → criar `.cursor/rules/<mesmo-nome>.mdc` com a mesma `description`, `globs` pela pasta que a skill cobre (`apps/backend/**`, `apps/frontend/**`, `**/*.md`) ou vazio se for regra sem escopo de arquivo (ex.: fluxo de Git), e corpo apontando para o `SKILL.md`.
3. Para skill de ação (`context: fork` + `disable-model-invocation: true`) → criar `.cursor/commands/<mesmo-nome>.md`, Markdown puro, com o mesmo fluxo de passos.
4. Para subagente (`.claude/agents/<nome>.md`) → criar `.cursor/agents/<nome>.md` com a mesma `description`, `model: inherit`, corpo apontando para o agente Claude e para as rules equivalentes, com os "Limites rígidos" e a seção "Saída" copiados por extenso (são curtos e críticos de segurança — não dependem de o outro arquivo ser lido).
5. Atualizar este guia só se o mecanismo do Cursor mudar — não a cada rule/agent novo (isso é o papel do `.cursor/` em si, não deste documento).

## 9. Exemplo real neste repositório

`.cursor/agents/git.md` segue a receita do passo 4: `description` igual à do `.claude/agents/git.md`, corpo apontando para ele e para as rules `branch-flow.mdc`, `conventional-commits.mdc` e `pull-request.mdc`, com os limites rígidos (nunca commitar em `main`/`homolog`/`develop`, nunca forçar push sem pedido explícito) copiados por extenso. `.cursor/commands/git.md` e `.cursor/commands/pr.md` espelham as skills de ação `git` e `pr`. Use esses três como modelo ao criar algo novo.
