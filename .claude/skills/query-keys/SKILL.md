---
name: query-keys
description: Mantém as chaves do TanStack Query centralizadas em um único queryKeys e invalida a chave certa em toda mutação. Use sempre que for criar ou revisar um useQuery ou useMutation no apps/frontend.
user-invocable: false
---

# query-keys

Regra completa está em [`docs/architecture/architecture-web.md`](../../../docs/architecture/architecture-web.md) §12.4 — leia se houver dúvida. Esta skill é o passo a passo de aplicação.

## Passo a passo

1. Toda chave vem do objeto `queryKeys` exportado de um único lugar em `src/api/` — adicionar a chave nova ali, com `as const`:

   ```ts
   export const queryKeys = {
   	teachers: ["teachers"] as const,
   	wellbeingModules: ["wellbeing", "modules"] as const,
   	reportSummary: ["reports", "summary"] as const,
   }
   ```

2. Chave com parâmetro (página, filtro) é derivada da chave base, para que invalidar a base invalide todas as variações: `[...queryKeys.teachers, { page }]`.
3. Nunca escrever array de chave inline em `useQuery`/`invalidateQueries` — chave duplicada é cache que não invalida.
4. Todo `useMutation` invalida, no `onSuccess`, a chave base do recurso que afeta (e a de `reportSummary` se a mutação mexe num número do dashboard).
5. Estado de servidor nunca vai para `useState`/contexto — `useState` só para o que é local (modal aberto, busca, passo do formulário).

## Checagem antes de terminar

Nenhum `queryKey: [` literal fora do arquivo de `queryKeys`. Toda mutação nova tem `onSuccess` com `invalidateQueries`, coberto por teste.
