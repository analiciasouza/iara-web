---
name: pull-request
description: Abre pull request seguindo o fluxo do projeto — base sempre develop, nunca homolog nem main. Use sempre que for abrir ou criar um PR neste repositório.
user-invocable: false
---

# pull-request

Regra completa está em [`docs/git-workflow.md`](../../../docs/git-workflow.md) §"Pull Requests" — leia se houver dúvida, principalmente sobre a pré-checagem antes de abrir. Este skill é o passo a passo de aplicação.

## Passo a passo

1. Confirmar que o `gh` está autenticado (`gh auth status`); se não estiver, pedir para o usuário rodar `gh auth login` — nunca tentar autenticar em nome dele.
2. Confirmar que a branch atual não é `main`, `homolog` nem `develop`. Se for, parar e perguntar qual branch de trabalho usar (ver skill [`branch-flow`](../branch-flow/SKILL.md)).
3. Confirmar que a branch está publicada e com todos os commits enviados (`git push`, se faltar).
4. Rodar lint/testes relevantes à mudança quando isso for rápido (tabela de comandos em `CLAUDE.md`); se algo falhar, sinalizar ao usuário em vez de abrir o PR silenciosamente.
5. Abrir com `gh pr create --base develop --head <branch atual>`:
   - Título no padrão Conventional Commits (ver skill [`conventional-commits`](../conventional-commits/SKILL.md)).
   - Corpo em bullets resumindo as mudanças reais do diff contra `develop`.
6. Se a mudança também alterou uma decisão descrita em `docs/prd.md` ou `architecture-*.md`, confirmar que o doc foi atualizado junto e mencionar isso no corpo do PR.

## Limite

Nunca abrir PR com `--base homolog` ou `--base main` — as promoções `develop → homolog` e `homolog → main` são decisão do time, fora deste skill (ver `docs/git-workflow.md`). Nunca fazer merge/squash do PR.
