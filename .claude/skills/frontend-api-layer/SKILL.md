---
name: frontend-api-layer
description: Centraliza toda chamada à API do painel em src/api/ — client.ts com Bearer, tradução de erro e fila de refresh, e um hook TanStack Query por recurso; nenhuma rota chama fetch direto. Use sempre que for implementar ou revisar código do apps/frontend que lê ou escreve dado do backend.
user-invocable: false
---

# frontend-api-layer

Regra completa está em [`docs/architecture/architecture-web.md`](../../../docs/architecture/architecture-web.md) §10, §12.1–§12.3 e em [`docs/frontend-engineering-guidelines.md`](../../../docs/frontend-engineering-guidelines.md) — leia se houver dúvida. Esta skill é o passo a passo de aplicação.

## Passo a passo

1. Confirmar que o endpoint existe em `architecture-web.md` §6.1. Se não existir, parar e sinalizar escopo novo — nunca criar *server function* ou rota Nitro para suprir a falta.
2. Se o backend mudou o contrato, rodar `bun run gen:api` antes de escrever código; nunca editar `src/api/types.gen.ts` à mão.
3. Tipar request e response com os tipos de `#/api/types.gen` — nunca `interface` escrita à mão duplicando o schema.
4. Toda chamada HTTP passa por `src/api/client.ts`, que:
   - lê o host de `import.meta.env.VITE_API_BASE_URL` (só o host, sem `/api/v1`) e usa o caminho completo da chave de `types.gen.ts`;
   - injeta `Authorization: Bearer <access>`;
   - em `401`, enfileira as chamadas e dispara **um único** `POST /auth/token/refresh/` (via `src/auth/refresh.ts`); refresh válido → reenvia a fila; recusado com 4xx → limpa o storage e volta para `/login` (falha de rede/5xx não encerra a sessão);
   - traduz o envelope `{ error: { code, message, details } }` num erro tipado que a UI consome.
5. Criar/estender o hook do recurso em `src/api/<recurso>.ts` (`useTeachers`, `useCreateTeacher`...) usando `client.ts` e a chave de `queryKeys` (skill `query-keys`).
6. A rota em `src/routes/` só consome o hook — nunca importa `fetch`, `client.ts` direto nem monta URL.

## Checagem antes de terminar

`grep -rn "fetch(" apps/frontend/src/routes apps/frontend/src/components` não encontra nada. Nenhum `createServerFn` nem rota de API do servidor no diff. O novo hook tem teste com `fetch` mockado.
