---
name: pr
description: Abre um pull request contra develop, seguindo o fluxo de branches do projeto. Invocado só pelo usuário via /pr.
argument-hint: "[título ou contexto opcional do PR]"
context: fork
agent: git
background: false
disable-model-invocation: true
---

Rodar o fluxo completo de PR neste repositório:

1. Verificar a branch atual.
   - Se for `main`, `homolog` ou `develop`, parar e perguntar ao usuário o nome/tipo da branch a criar (não decidir sozinho) — toda branch nova ramifica de uma `develop` atualizada.
   - Caso já exista uma branch de trabalho (feature/fix/etc.), seguir com ela.
2. Garantir que os commits pendentes existem e seguem Conventional Commits (se houver mudanças não commitadas, avisar o usuário antes de commitar — este comando não faz `git add -A` silencioso como o `/git`).
3. Fazer push da branch, se ainda não estiver publicada ou se houver commits novos.
4. Abrir o PR com `gh pr create --base develop --head <branch atual>`:
   - Título no padrão Conventional Commits, usando "$ARGUMENTS" como contexto/título sugerido quando fornecido.
   - Corpo em bullets resumindo as mudanças reais do diff da branch contra `develop`.
5. **Nunca** abrir PR contra `homolog` ou `main` — as promoções `develop` → `homolog` e `homolog` → `main` são decisão do time, fora deste comando (ver `docs/git-workflow.md`).

Ao final, reportar a URL do PR criado, a branch de origem e a base (`develop`).
