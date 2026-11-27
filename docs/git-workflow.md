# Fluxo de Git e GitHub

Regras e convenções que o subagente `git` (ver `.claude/agents/git.md`) segue para tudo que envolve Git e GitHub neste repositório. Este documento é a fonte da verdade — mudanças no fluxo de branches, commits ou PR são feitas aqui, não hardcoded no agente ou nos comandos `/git` e `/pr`.

## Branches fixas

| Branch | Papel |
|---|---|
| `main` | Produção — release estável `vX.Y.Z` a cada push (ver `ci-cd.md`) |
| `homolog` | Homologação — pre-release beta `vX.Y.Z-beta.N` a cada push |
| `develop` | Integração — onde toda branch de trabalho entra via PR |

Nenhuma outra branch é fixa — todas as demais (feature, fix, chore, etc.) são temporárias e descartadas após o merge.

## Criação de branch

Toda branch nova **ramifica sempre de `develop`**, nunca de `main`. Antes de criar, sincronize a develop local com o remoto (`git fetch` + `git pull` ou equivalente) para não ramificar de uma develop desatualizada.

Nome da branch em inglês, no padrão `<tipo>/<descricao-curta-em-kebab-case>`, com `<tipo>` alinhado aos tipos de commit convencional (ver abaixo): `feature/`, `fix/`, `chore/`, `refactor/`, `docs/`, `test/`, `perf/`, `ci/`, `build/`.

Exemplos: `feature/lesson-plan-generation`, `fix/schedule-duplicate-notification`, `docs/update-architecture-web`.

## Commits — Conventional Commits, em inglês completo

Mensagem de commit segue [Conventional Commits](https://www.conventionalcommits.org/) integralmente em inglês (título, corpo e rodapé) — mesmo o projeto documentando e comentando em pt-BR (ver `CLAUDE.md`), a mensagem de commit é uma exceção deliberada, por convenção de mercado e para manter o histórico de git legível em qualquer ferramenta.

Formato:

```
<type>(<optional scope>): <short summary in imperative mood>

<optional body — explains what and why, not how>

<optional footer — BREAKING CHANGE:, refs, co-authors>
```

Tipos aceitos: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.

Regras:

- Título com no máximo ~72 caracteres, no imperativo (`add`, não `added`/`adds`).
- Escopo opcional referencia a área tocada (`feat(backend): ...`, `fix(frontend): ...`, `docs(ia): ...`).
- Corpo só quando o "porquê" não é óbvio pelo diff — não repetir o título em outras palavras.
- Mudança que quebra contrato público leva rodapé `BREAKING CHANGE: <explicação>` (raríssimo neste projeto — ver regra 4 do `CLAUDE.md` sobre `/api/v1/`).
- Trailers de atribuição de sessão (`Co-Authored-By:`, `Claude-Session:`), quando aplicáveis, vão no rodapé, depois do corpo.

Um commit por unidade lógica de mudança — não misturar `feat` com `fix` não relacionado no mesmo commit.

## Arquivos que nunca entram no commit

Antes de `git add -A`, checar se algo sensível ou indevido está sendo incluído: segredos (`.env`, chaves, tokens, `*.pem`), configuração local (`local_settings.py`, `db.sqlite3`), ou qualquer arquivo que o `.gitignore` deveria cobrir mas não cobre. Encontrando algo assim, parar e avisar o usuário antes de commitar — não decidir sozinho excluir do commit nem seguir em frente.

## Divergência com o remoto

Se `git push` for rejeitado por non-fast-forward (alguém mais commitou na mesma branch remota), reconciliar com `git fetch` + `rebase` (preferencial, mantém histórico linear) ou `merge` — nunca com `--force`. Havendo conflito, parar e pedir para o usuário resolver; não escolher um lado do conflito sozinho.

## Pull Requests

Todo PR aberto por este fluxo **compara sempre com `develop`** (`base = develop`), independentemente da branch de origem. Isso cobre o caminho normal: `feature/*`, `fix/*`, etc. → `develop`.

As promoções `develop` → `homolog` (gera beta) e `homolog` → `main` (gera release estável) também acontecem via PR, mas são decisão do time e só são abertas com pedido explícito do usuário — os comandos `/git` e `/pr` nunca abrem PR de promoção sozinhos.

Título do PR segue o mesmo padrão de Conventional Commits do commit principal da branch. Corpo do PR resume as mudanças (bullets) e referencia issue/contexto quando existir.

Antes de abrir o PR:

1. Confirmar que o `gh` está autenticado (`gh auth status`); se não estiver, pedir para o usuário rodar `gh auth login` — não tentar autenticar em nome dele.
2. Confirmar que a branch atual não é `main` nem `develop`.
3. Confirmar que há commits pendentes de push (ou fazer o push).
4. Rodar lint/testes relevantes ao que mudou quando isso for rápido (ver tabela de comandos em `CLAUDE.md`) — sinalizar ao usuário se algo falhar, não abrir o PR silenciosamente com falha.
5. Se a mudança de código também alterou uma decisão descrita em `docs/prd.md` ou em `architecture-*.md`, confirmar que o doc foi atualizado junto (regra do `CLAUDE.md`: "atualize-os junto com o código quando uma decisão mudar") e mencionar isso no corpo do PR.

## Depois do merge (fora do escopo dos comandos, mas vale documentar)

Branch de feature/fix é apagada (local e remota) depois do merge em `develop` — mantém o repositório enxuto. Isso é uma ação manual do time na revisão do PR, não algo que `/git` ou `/pr` fazem sozinhos.

## O que este fluxo nunca faz, sem exceção

- Commitar ou dar push direto em `main`, `homolog` ou `develop`.
- Abrir PR de promoção (`develop` → `homolog` ou `homolog` → `main`) sem pedido explícito do usuário.
- Fazer merge/squash do PR — isso fica a critério do time na revisão.
- Resolver conflito de rebase/merge escolhendo um lado sozinho.
- Excluir ou ignorar um arquivo sensível do commit sem avisar o usuário.

## Única exceção que existe, e só com pedido explícito nesta conversa

- Force-push (`--force`/`--force-with-lease`). Mesmo assim, nunca em `main`, `homolog` ou `develop`.
