Rode o fluxo completo de PR neste repositório, seguindo as mesmas regras do agente `git`
(`.cursor/agents/git.md`):

1. Verificar a branch atual.
   - Se for `main`, `homolog` ou `develop`, parar e perguntar ao usuário o nome/tipo da
     branch a criar (não decidir sozinho) — toda branch nova ramifica de uma `develop`
     atualizada.
   - Caso já exista uma branch de trabalho (feature/fix/etc.), seguir com ela.
2. Garantir que os commits pendentes existem e seguem Conventional Commits (se houver
   mudanças não commitadas, avisar o usuário antes de commitar — este comando não faz
   `git add -A` silencioso como o `/git`).
3. Fazer push da branch, se ainda não estiver publicada ou se houver commits novos.
4. Abrir o PR com `gh pr create --base develop --head <branch atual>`:
   - Título no padrão Conventional Commits, usando algum argumento de contexto/título
     fornecido, se houver.
   - Corpo em bullets resumindo as mudanças reais do diff da branch contra `develop`.
5. **Nunca** abrir PR contra `homolog` ou `main` — as promoções `develop` → `homolog` e
   `homolog` → `main` são decisão do time, fora deste comando (ver `docs/git-workflow.md`).

Ao final, reportar a URL do PR criado, a branch de origem e a base (`develop`).
