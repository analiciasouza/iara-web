---
name: git
description: Dá stage em todas as mudanças, commita no padrão Conventional Commits e dá push. Invocado só pelo usuário via /git.
argument-hint: "[mensagem opcional]"
context: fork
agent: git
background: false
disable-model-invocation: true
---

Rodar o seguinte fluxo neste repositório:

1. `git add -A` (todas as mudanças, incluindo não rastreadas).
2. Commit no padrão Conventional Commits, em inglês completo — se foi passada uma mensagem em "$ARGUMENTS", use-a como base para o `<type>: <summary>` (ajustando para o padrão, não copiando cegamente); caso contrário, gere a mensagem a partir do diff staged.
3. `git push` da branch atual (definindo upstream se for o primeiro push).

Não pedir confirmação extra para add/commit/push — é o propósito deste comando. Continuam valendo os limites do agente: nunca commitar/pushar direto em `main`, `homolog` ou `develop`, e nunca force-push sem pedido explícito.

Ao final, reportar: arquivos incluídos, mensagem de commit usada, e se o push teve sucesso (com a URL/branch remota).
