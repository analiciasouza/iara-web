Rode o seguinte fluxo neste repositório, seguindo as mesmas regras do agente `git`
(`.cursor/agents/git.md`):

1. `git add -A` (todas as mudanças, incluindo não rastreadas).
2. Commit no padrão Conventional Commits, em inglês completo — se foi passado algum
   argumento de mensagem, use-o como base para o `<type>: <summary>` (ajustando para o
   padrão, não copiando cegamente); caso contrário, gere a mensagem a partir do diff staged.
3. `git push` da branch atual (definindo upstream se for o primeiro push).

Não pedir confirmação extra para add/commit/push — é o propósito deste comando. Continuam
valendo os limites do agente: nunca commitar/pushar direto em `main`, `homolog` ou `develop`,
e nunca force-push sem pedido explícito.

Ao final, reportar: arquivos incluídos, mensagem de commit usada, e se o push teve sucesso
(com a URL/branch remota).
