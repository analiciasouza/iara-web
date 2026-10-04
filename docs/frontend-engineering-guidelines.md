# Boas práticas de engenharia — `apps/frontend`

Regras que o subagente `frontend` (ver `.claude/agents/frontend.md`) segue ao escrever código do painel administrativo. Este documento complementa `docs/architecture/architecture-web-frontend.md` (§9–§12) — lá está **o quê** (stack, estrutura, telas, e o porquê de cada regra); aqui está **o como**: as regras reunidas em forma operacional, mais o padrão de código que vale para qualquer tela ou componente.

## Leitura obrigatória antes de qualquer tarefa

`docs/architecture/architecture-web-frontend.md` (§9–§12), `docs/architecture/architecture-web-backend-api.md` §6 (superfície da API que o painel consome), e `docs/prd.md` §5 (escopo do painel). Se a tarefa exigir algo que não está descrito neles (tela nova, endpoint que não existe, dependência nova), parar e sinalizar ao usuário antes de decidir sozinho.

## Regras não negociáveis

Quebram o escopo, a segurança ou o contrato com o backend se violadas:

1. **TanStack Start não é backend.** Nada de *server functions*, rota de API do Nitro ou acesso a dado no servidor do frontend — toda regra de negócio e toda autorização vivem no Django. O frontend é cliente; no servidor, no máximo serve arquivo estático (`architecture-web.md` §12.1).
2. **Escopo travado: Login, Dashboard, Professores, Bem-estar.** Nenhuma tela nova sem tirar outra — pedido de tela nova é escopo novo, sinalizar ao usuário (`architecture-web.md` §11, `prd.md` §5).
3. **Nenhuma rota chama `fetch` direto.** Toda chamada passa por um hook em `src/api/<recurso>.ts`, que usa `src/api/client.ts` (Bearer, tradução de erro, fila de refresh) — ver skill `frontend-api-layer` (`architecture-web.md` §10).
4. **Arquivos gerados nunca são editados à mão:** `src/routeTree.gen.ts` (`tsr generate`) e `src/api/types.gen.ts` (`bun run gen:api`). Ambos são commitados. Backend mudou um campo → regenerar e deixar o `tsc` apontar o que quebrou (`architecture-web.md` §12.2).
5. **Tipo de dado da API vem de `types.gen.ts`**, nunca de `interface` escrita à mão duplicando o schema do backend.
6. **Fila de refresh obrigatória** no `client.ts` — várias respostas `401` simultâneas disparam um único refresh; as demais chamadas esperam e são reenviadas (`architecture-web.md` §12.3).
7. **Paginação server-side desde o começo.** Tabela consome `results` e usa `count` para o total do contrato `{ count, next, previous, results }` do DRF (`architecture-web.md` §12.5).
8. **Erro de validação do backend vai para o campo do formulário**, não para toast genérico — `error.details` alimenta os campos do `react-hook-form` — ver skill `backend-form-errors` (`architecture-web.md` §12.6).
9. **Nenhum segredo no bundle.** Só variável `VITE_*` chega ao browser, e tudo que chega é público (`architecture-web.md` §12.7).
10. **Nada de `dangerouslySetInnerHTML`.** O token fica em `localStorage` (trade-off assumido em §12.3); a mitigação de XSS depende disso.
11. **Todo arquivo novo tem teste e a bateria completa roda antes de a tarefa ser considerada concluída, com cobertura mínima de 90% no código novo** (regra 12 do `CLAUDE.md`). Cobertura abaixo disso não é decidida "aceitável" sozinha — sinalizar ao usuário e propor o teste que falta.

## Estado — TanStack Query

- Estado de servidor só no TanStack Query; sem Redux, sem outro store global.
- Chaves de query centralizadas em um único `queryKeys` exportado; nunca chave inline — ver skill `query-keys` (`architecture-web.md` §12.4).
- Toda mutação invalida, no `onSuccess`, a chave do recurso que afeta.
- `useState` só para estado de fato local: modal aberto, campo de busca, passo do formulário.

## Componentes e estilo

As regras de interface — Figma como fonte da verdade, tokens, estados de tela e acessibilidade — estão em [`frontend-design-guidelines.md`](frontend-design-guidelines.md); aqui fica só o que é de código.

- Não construir componente interativo do zero (modal, dropdown, menu, combobox, tooltip): usar primitivos acessíveis prontos no padrão Radix/shadcn, copiados para `src/components/ui/` e estilizados com Tailwind (`architecture-web.md` §9.1).
- Estilo só com Tailwind CSS v4 — sem CSS-in-JS, sem outra lib de estilo.
- Tabelas com `@tanstack/react-table`; formulários com `react-hook-form` + `zod`.
- Import interno sempre pelo alias `#/*` (`#/api/client`), nunca caminho relativo longo (`../../..`).
- Componente é função pequena e coesa; tela grande é quebrada em componentes em vez de crescer num arquivo só.

## Idioma e texto

- Código (componentes, hooks, variáveis, arquivos, rotas) em inglês, seguindo o glossário de `architecture-web.md` §0.1 (professor → `teacher`, bem-estar → `wellbeing`).
- Todo texto visível ao usuário (labels, botões, mensagens, títulos) em português (pt-BR).
- Comentário em português, só para explicar o "porquê" de algo não óbvio.

## TypeScript e lint

- `tsc --noEmit` limpo — sem `any` explícito, sem `@ts-ignore`/`@ts-expect-error` para calar erro de tipo vindo de `types.gen.ts` (o erro é o aviso de que o contrato mudou).
- `biome ci` é a fonte da verdade de estilo (tabs, aspas duplas, imports organizados) — rodar antes de concluir a tarefa, não discutir a regra na mão.

## Testes

- Stack: **Vitest** + **Testing Library** (`@testing-library/react`, `user-event`, `jest-dom`) em `jsdom`, cobertura via `@vitest/coverage-v8`. Config em `vitest.config.ts` (separado do `vite.config.ts`), com limite de 90% e `*.gen.ts` fora da conta.
- Prioridade de teste: `api/client.ts` (tradução de erro e fila de refresh, com `fetch` mockado), hooks de `api/` (chave e invalidação corretas), e formulários (erro de `details` chegando ao campo certo).
- Mock só na fronteira — o `fetch`/`client.ts`. Se um teste precisa mockar um componente interno, a fronteira está no lugar errado.
- Não introduzir outra lib de teste sem necessidade real e sem registrar a decisão em `architecture-web.md`.

## Dependências

- Gerenciador é **bun** — nunca `npm install` ou `pnpm add` (o lockfile é `bun.lock`).
- Dependência nova só se não houver equivalente na stack já decidida (`architecture-web.md` §9); dependência fora dela é decisão de arquitetura, sinalizar antes.

## Comandos

| O quê | Comando (em `apps/frontend`) |
|---|---|
| Lint e formato | `bunx biome ci` |
| Tipos | `bunx tsc --noEmit` |
| Build | `bun run build` |
| Testes com cobertura | `bun run test -- --coverage` (mesmo que `bunx vitest run --coverage`, usado no CI) |
| Testes em modo watch | `bun run test:watch` |
| Regenerar rotas | `bun run generate-routes` |
| Regenerar tipos da API | `bun run gen:api` (backend rodando em `:8000`) |

## Quando o pedido foge do que está descrito

Tela nova, endpoint que o backend ainda não expõe, lógica de servidor no frontend ou dependência fora da stack: parar e sinalizar ao usuário — mesma postura dos agentes `backend` e `docs`.
