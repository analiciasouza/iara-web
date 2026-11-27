# Guia — criar agentes e skills no Claude Code

Como estruturar subagentes e skills do Claude Code neste projeto. Baseado na documentação oficial ([sub-agents](https://code.claude.com/docs/en/sub-agents), [skills](https://code.claude.com/docs/en/skills)), lida em setembro de 2026. Este documento ensina o mecanismo geral; os agentes e skills já existentes (`git`, `docs`, `backend`, `frontend`) são o exemplo de referência — não repita a regra deles aqui, veja o arquivo real.

## 1. Modelo mental

Três peças, cada uma com um papel — misturar os papéis é a causa mais comum de estrutura confusa:

| Peça | O que é | Quando carrega |
|---|---|---|
| `CLAUDE.md` / `docs/*.md` | **Fato** — o que é verdade sobre o projeto (regra, decisão, convenção) | Sempre, toda sessão |
| Skill (`.claude/skills/<nome>/SKILL.md`) | **Procedimento** — passo a passo de uma tarefa específica | Sob demanda: quando invocada por nome ou por descrição |
| Subagente (`.claude/agents/<nome>.md`) | **Contexto isolado** — uma persona com ferramentas e system prompt próprios, rodando à parte da conversa principal | Quando delegado (por descrição ou explicitamente) |

Regra prática: se você fica colando a mesma instrução no chat, é skill. Se uma seção do `CLAUDE.md` virou um procedimento de várias etapas em vez de um fato, também é skill. Se a tarefa precisa de ferramentas restritas, produz muito output que não será reaproveitado, ou merece uma persona/especialização própria, é subagente.

## 2. Onde cada arquivo mora

| Tipo | Caminho | Escopo |
|---|---|---|
| Subagente do projeto | `.claude/agents/<nome>.md` | Só este repositório |
| Subagente pessoal | `~/.claude/agents/<nome>.md` | Todos os seus projetos |
| Skill do projeto | `.claude/skills/<nome>/SKILL.md` | Só este repositório |
| Skill pessoal | `~/.claude/skills/<nome>/SKILL.md` | Todos os seus projetos |

**Comandos antigos (`.claude/commands/<nome>.md`) foram unificados em skills** — `.claude/commands/deploy.md` e `.claude/skills/deploy/SKILL.md` criam o mesmo `/deploy` e funcionam igual. Arquivos antigos em `commands/` continuam funcionando, mas skill é o formato recomendado agora (suporta arquivos de apoio na mesma pasta e controle de quem invoca — ver §5). Não crie `.claude/commands/` novo neste projeto; use skill.

## 3. Quando criar o quê

| Sinal | Criar |
|---|---|
| Regra vale para quase toda tarefa ("nunca commitar em `main`") | Fato em `docs/*.md`, resumido em `CLAUDE.md` |
| Procedimento de várias etapas que só importa às vezes | Skill |
| Ação com efeito colateral que só o usuário deve disparar (commit, deploy, PR) | Skill com `disable-model-invocation: true` |
| Persona especializada, ferramentas restritas, ou tarefa cujo output não precisa voltar para o contexto principal | Subagente |
| Trabalho repetido com as mesmas instruções | Subagente (reuso) |

## 4. Anatomia de um subagente

Arquivo `.claude/agents/<nome>.md`, frontmatter YAML + corpo em markdown (o system prompt).

| Campo | Obrigatório | Descrição |
|---|---|---|
| `name` | Sim | Minúsculas e hífen, sem `:` nem `-` no início |
| `description` | Sim | Quando delegar a este agente — 2-3 frases, é o que decide o roteamento |
| `tools` | Não | Lista de ferramentas permitidas; sem o campo, herda todas |
| `disallowedTools` | Não | Lista de ferramentas negadas (aplicada antes de `tools`) |
| `skills` | Não | Skills pré-carregadas por completo no início da execução do agente |
| `model` | Não | `sonnet`, `opus`, `haiku`, `fable`, ou `inherit` |
| `permissionMode`, `maxTurns`, `color`, `memory` | Não | Ver documentação oficial para o caso avançado |

**Regra de ouro para não duplicar `description` e corpo:** a `description` é carregada em toda decisão de roteamento e conta para um limite agregado de contexto — mantenha-a curta (gatilho de quando usar). O detalhe de comportamento, exemplo e regra de domínio vai no corpo, carregado só quando o agente é de fato invocado.

```yaml
---
name: test-fixer
description: Corrige testes que estão falhando. Use quando precisar resolver falha de teste.
tools: Read, Edit, Bash
---

Você é especialista em depurar falha de teste. Dado um teste falhando:
1. Leia o teste e a mensagem de erro
2. Identifique a causa raiz
3. Aplique a correção mínima
4. Confirme que todos os testes passam
```

## 5. Anatomia de uma skill

Arquivo `.claude/skills/<nome>/SKILL.md`. O diretório vira o nome do comando (`/<nome>`); só `description` é recomendado.

| Campo | Descrição |
|---|---|
| `description` | O que a skill faz e quando usar — decide a invocação automática por Claude |
| `disable-model-invocation` | `true` = só o usuário invoca (`/nome`); Claude nunca decide sozinho. Usar em ação com efeito colateral |
| `user-invocable` | `false` = só Claude invoca; some do menu `/`. Usar em conhecimento de fundo que não é uma ação |
| `allowed-tools` | Ferramentas pré-aprovadas só no turno que invoca a skill |
| `context: fork` | Roda a skill como um subagente isolado, sem acesso ao histórico da conversa |
| `agent` | Qual subagente usar com `context: fork` (padrão: `general-purpose`) |
| `background` | Com `context: fork`, se roda em segundo plano (padrão `true`) ou espera o resultado no mesmo turno (`false`) |
| `argument-hint`, `paths` | Dica de autocomplete; restrição de quando ativar por padrão de caminho |

**Mantenha o corpo enxuto.** Uma vez invocada, o conteúdo da skill fica no contexto entre turnos — cada linha é custo recorrente. Diga o que fazer, não narre o porquê (isso já está no doc de origem, referenciado por link).

## 6. Os dois jeitos de ligar skill e subagente

| Padrão | System prompt | Tarefa | Quando usar |
|---|---|---|---|
| `skills:` no frontmatter do subagente | Corpo do subagente | Mensagem de delegação de quem chamou | Conhecimento de referência que o agente **sempre** deve ter (convenção, regra, passo a passo de uma responsabilidade dele) |
| Skill com `context: fork` + `agent:` | Do tipo de agente apontado | Conteúdo do `SKILL.md` | **Ação** pontual, disparável por comando (`/nome`), com passo a passo explícito — não funciona para skill que só descreve convenção sem tarefa |

Os dois não se confundem: o primeiro é "o agente já nasce sabendo isso"; o segundo é "essa ação roda usando aquele agente como executor". Um mesmo subagente pode ter as duas coisas ao mesmo tempo — skills de referência pré-carregadas para o dia a dia, e skills de ação separadas com `context: fork` para disparar tarefas específicas nele.

## 7. Boas práticas (o que evita retrabalho)

- **Não repita a regra em três lugares.** O fato vive em `docs/*.md`; a skill é o passo a passo derivado dele, com link de volta (`ver docs/x.md §y`); o subagente só referencia a skill, não reescreve o passo a passo.
- **`disable-model-invocation: true` em toda skill com efeito colateral** (commit, push, deploy, envio de mensagem) — nunca deixe Claude decidir sozinho disparar isso.
- **`user-invocable: false` em toda skill que é conhecimento, não ação** — evita poluir o menu `/` com algo que não faz sentido o usuário digitar.
- **Pré-carregue (`skills:`) em vez de instruir "chame a skill X" em texto** — pré-carregar é determinístico (o conteúdo já está lá); instrução em prosa depende do modelo lembrar de chamar a ferramenta.
- **`SKILL.md` sob ~500 linhas; corpo do subagente enxuto.** Referência extensa vai em arquivo de apoio na mesma pasta da skill (`reference.md`), carregado só quando citado.

## 8. Receita para criar um agente novo neste repositório

1. A regra de domínio já existe em algum `docs/*.md`? Se não, é escopo novo — não documente nem construa agente em cima de decisão que ninguém tomou.
2. Criar (ou apontar para) o doc de regras em `docs/` — fonte da verdade, pt-BR, sob 300 linhas (ver `docs/documentation-guidelines.md`).
3. Quebrar as regras não negociáveis em skills de referência, uma por regra/procedimento coeso, com `user-invocable: false` e link de volta ao doc.
4. Criar `.claude/agents/<nome>.md` com `description` de 2-3 frases (gatilho + exclusão do que ele **não** cobre) e `skills:` listando as skills do passo 3.
5. Se o agente também expõe uma ação disparável pelo usuário (`/algo`), criar uma skill separada com `context: fork`, `agent: <nome>`, `disable-model-invocation: true` — não reaproveitar o nome de uma skill de referência para isso.
6. Atualizar o índice de docs no topo do `CLAUDE.md` com o novo arquivo de regras, se um novo foi criado.

## 9. Exemplo real neste repositório

O agente `git` (`.claude/agents/git.md`) segue a receita inteira: regras em `docs/git-workflow.md`, três skills de referência pré-carregadas (`branch-flow`, `conventional-commits`, `pull-request`, todas `user-invocable: false`), e duas skills de ação (`git`, `pr`) com `context: fork` + `agent: git` + `disable-model-invocation: true`. Os agentes `docs`, `backend` e `frontend` seguem o mesmo molde, sem a parte de ação. Use qualquer um dos quatro como modelo ao criar um agente novo.
