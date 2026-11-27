# Painel administrativo IARA (`apps/frontend`)

Painel web do administrador: **Login**, **Dashboard**, **Professores** e **Bem-estar**. React 19 + TanStack Start em modo SPA (sem Nitro, sem *server functions*), TanStack Router/Query/Table, react-hook-form + zod e Tailwind v4.

Toda regra de negócio e todo acesso a dado vivem no backend Django (`apps/backend`); este app só consome a API `/api/v1/`. Arquitetura em [`architecture-web-frontend.md`](../../docs/architecture/architecture-web-frontend.md), boas práticas em [`frontend-engineering-guidelines.md`](../../docs/frontend-engineering-guidelines.md) e design em [`frontend-design-guidelines.md`](../../docs/frontend-design-guidelines.md).

## Pré-requisitos

- [Bun](https://bun.sh) — gerenciador de pacotes e executor dos scripts.
- Backend rodando em `http://localhost:8000` para usar o painel e para regenerar os tipos da API (ver o `CLAUDE.md` da raiz).
- Um usuário com papel `ADMIN` no backend. O painel recusa qualquer outro papel.

## Instalação

```bash
cd apps/frontend
bun install
cp .env.example .env
```

## Variáveis de ambiente

| Variável | Exemplo | Para quê |
|---|---|---|
| `VITE_API_BASE_URL` | `http://localhost:8000` | Host do backend, sem `/api/v1` (os caminhos de `src/api/types.gen.ts` já trazem o prefixo) |

Toda variável `VITE_*` vai para o *bundle* e é pública: nunca coloque segredo no `.env`.

## Rodar em desenvolvimento

```bash
bun run dev          # http://localhost:3000
```

O backend (`honcho -f Procfile.dev start` em `apps/backend`) precisa estar de pé em outro terminal.

## Comandos

| Comando | O que faz |
|---|---|
| `bun x biome ci` | Lint e formatação (o mesmo que o CI roda) |
| `bun x biome check --write` | Corrige lint e formatação localmente |
| `bun x tsc --noEmit` | Checagem de tipos |
| `bun run test` | Testes (`vitest run`) |
| `bun x vitest run --coverage` | Testes com cobertura. Falha abaixo de 90% (limite em `vitest.config.ts`) |
| `bun run test:watch` | Testes em modo observação |
| `bun run build` | Build estático em `dist/client/` (o *shell* é pré-renderizado em `_shell.html`) |
| `bun run preview` | Serve o build localmente |
| `bun run gen:api` | Regenera `src/api/types.gen.ts` a partir do OpenAPI do backend local |
| `bun run generate-routes` | Regenera `src/routeTree.gen.ts` (o `dev` e o `build` já fazem isso) |

`src/routeTree.gen.ts` e `src/api/types.gen.ts` são **gerados e commitados**: nunca edite à mão. Depois de qualquer mudança de contrato no backend, rode `bun run gen:api` com o backend no ar e commite o arquivo junto.

Antes de abrir PR, rode `biome ci`, `tsc --noEmit`, `vitest run --coverage` e `bun run build`. O CI roda os quatro ([`docs/ci-cd.md`](../../docs/ci-cd.md)).

## Estrutura

```
src/
├── api/            # client.ts (Bearer, erro tipado, fila de refresh), um hook TanStack Query por recurso, query-keys.ts
├── auth/           # sessão, armazenamento dos tokens, refresh e contexto de autenticação
├── components/     # layout (AdminLayout, Sidebar, Topbar), estados reaproveitados e componentes por tela
│   └── ui/         # primitivos acessíveis (Radix, padrão shadcn) estilizados com Tailwind
├── lib/            # formatação, erro de formulário vindo da API, utilitários
├── routes/         # rotas por arquivo; _authenticated.tsx guarda as telas que exigem sessão de ADMIN
├── test/           # setup do Vitest, mock HTTP e helpers de renderização
└── styles.css      # tokens do design (cor, tipografia, espaçamento, raio)
```

## Convenções que mais pegam

- Nenhuma rota chama `fetch` direto: toda chamada passa por `src/api/`.
- Chaves do TanStack Query só em `src/api/query-keys.ts`, e toda mutação invalida a chave certa.
- Erro de validação do backend (`error.details`) vai para o campo do formulário, não para um aviso genérico.
- Toda tela trata carregando, vazio, erro e com dados. Toda mutação mostra progresso, sucesso e erro.
- Cor, fonte e espaçamento só por token de `styles.css`, consumido por utilitário Tailwind (sem hexadecimal no componente).
- Código em inglês, comentários e textos da tela em pt-BR.
