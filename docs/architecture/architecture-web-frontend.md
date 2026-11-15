# Arquitetura web — `apps/frontend` (§9–§12)

Parte de [`architecture-web.md`](architecture-web.md), que traz o índice, o escopo e a convenção de idioma. A numeração das seções (§) é a do documento único original, para que as referências `architecture-web.md §N` continuem valendo.

## 9. Stack real

O projeto já está scaffoldado. Esta é a stack em uso:

| Item | Escolha |
|---|---|
| Framework | **React 19** + **TanStack Start** sobre **Vite 8**, em modo SPA (ver §12.1) |
| Roteamento | **TanStack Router** — file-based em `src/routes/`, com `routeTree.gen.ts` gerado |
| Estilo | **Tailwind CSS v4** via `@tailwindcss/vite` |
| Estado de servidor | `@tanstack/react-query` 5. Sem Redux |
| Tabelas | `@tanstack/react-table` **9** — a API difere da v8; não copiar exemplo da v8 |
| Formulários | `react-hook-form` 7 + `zod` 4 + `@hookform/resolvers` |
| Primitivos de UI | Padrão shadcn em `src/components/ui/`, sobre `@radix-ui/react-slot`, `react-label`, `react-dialog`, `react-alert-dialog`, `react-select`, `react-radio-group`, `react-switch` e `react-collapsible`; variantes com `class-variance-authority`, classes combinadas por `cn()` (`clsx` + `tailwind-merge`, em `lib/utils.ts`) |
| Ícones | `lucide-react` 1 — única biblioteca de ícones |
| Tokens e tema | Tokens semânticos do design em `src/styles.css`, fonte Inter; só tema claro (o design não tem tema escuro) |
| Tipos da API | `openapi-typescript` 7 (`bun run gen:api`) |
| Testes | `vitest` + Testing Library + `@vitest/coverage-v8`, em `jsdom`; config em `vitest.config.ts`, limite de 90% (regra 12 do `CLAUDE.md`), excluindo os `*.gen.ts` |
| Lint e formato | **Biome** — tabs, aspas duplas |
| Gerenciador | **bun** |
| Alias de import | `#/*` → `./src/*` |
| Porta de dev | **3000** |

### 9.1 Sobre componentes com Tailwind

A stack escolhida não traz biblioteca de componentes pronta — diferente de uma lib como Ant Design, tabela, modal e formulário são montados. Isso é mais trabalho.

**Consequência assumida:** a disciplina de **sete telas e nada mais** passa a ser ainda mais importante. Recomendação prática: usar primitivos acessíveis prontos (padrão Radix / shadcn, que são componentes copiados para o projeto e estilizados com Tailwind) em vez de escrever `<dialog>` e dropdown do zero. Acessibilidade de modal e menu é onde mais se perde tempo sem perceber.

## 10. Estrutura

```
apps/frontend/
├── src/
│   ├── routes/                    # TanStack Router — file-based
│   │   ├── __root.tsx             # só providers e shell HTML
│   │   ├── login.tsx
│   │   ├── _authenticated.tsx     # guarda de sessão ADMIN + AdminLayout
│   │   └── _authenticated/
│   │       ├── index.tsx          # dashboard
│   │       ├── teachers.tsx
│   │       └── wellbeing.tsx
│   ├── routeTree.gen.ts           # GERADO por `tsr generate` — não editar
│   ├── router.tsx
│   ├── api/
│   │   ├── client.ts              # único ponto de HTTP: Bearer + refresh + erro
│   │   ├── errors.ts              # ApiError (envelope de erro traduzido)
│   │   ├── auth.ts                # token, logout, useMe
│   │   ├── query-keys.ts
│   │   ├── query-client.ts        # política de retry
│   │   ├── types.gen.ts           # GERADO do OpenAPI — não editar
│   │   ├── reports.ts             # useReportSummary, relatórios da tela e exportação (CSV e Excel)
│   │   ├── teachers.ts            # listar, criar, editar/desativar
│   │   ├── institutions.ts        # listar, criar, vincular professor
│   │   ├── wellbeing.ts           # categorias, módulos (CRUD) e mídia (upload multipart, remoção)
│   │   └── ai-providers.ts        # modelos de IA: CRUD, ativar, testar conexão, listar modelos
│   ├── auth/
│   │   ├── auth-context.tsx
│   │   ├── storage.ts             # localStorage + sync de logout entre abas
│   │   ├── refresh.ts             # fila de refresh
│   │   └── session.ts             # ensureAdminSession, endSession
│   ├── assets/                    # imagens exportadas do Figma (ícones de tipo de arquivo)
│   ├── components/
│   │   ├── ui/                    # primitivos shadcn (button, input, label, form, skeleton, dialog, alert-dialog, select, radio-group, switch, collapsible, table, textarea)
│   │   ├── teachers/              # diálogos da tela Professores (criar, editar, desativar, vincular)
│   │   ├── wellbeing/             # ModuleForm.tsx (cadastro/edição no cartão), anexos, diálogos de exclusão, categorias (CategoriesSection.tsx), media-file.ts e module-labels.ts
│   │   ├── ai-providers/          # seção "Modelo de IA" de Configurações: aviso de impacto, cartão "Em uso", diálogos, provider-form.ts e provider-labels.ts
│   │   ├── DataTable.tsx          # tabela paginada no servidor, com os quatro estados
│   │   ├── ConfirmDestructiveDialog.tsx
│   │   ├── FileUpload.tsx         # área de arrastar/selecionar arquivo; quem usa inicia o envio
│   │   ├── FormActions.tsx        # rodapé "Cancelar" + ação do formulário; `formId` para rodapé fora do <form>, `variant="page"` no cartão
│   │   ├── StatusNotice.tsx       # confirmação de sucesso (role="status")
│   │   ├── AdminLayout.tsx        # Sidebar + Topbar + conteúdo + AppFooter
│   │   ├── Sidebar.tsx
│   │   ├── Topbar.tsx
│   │   ├── AppFooter.tsx
│   │   ├── PageHeader.tsx         # título, descrição e ação da tela
│   │   ├── ContentCard.tsx        # cartão de conteúdo; dono da margem de página
│   │   ├── StatCard.tsx
│   │   ├── ErrorState.tsx         # erro de query + "Tentar novamente"
│   │   └── RouteFeedback.tsx
│   ├── lib/                       # utils.ts (cn), form-errors.ts, format.ts (pt-BR)
│   └── styles.css                 # tokens do design
├── biome.json
├── tsr.config.json
├── vite.config.ts
└── package.json
```

**Dois arquivos gerados, nunca editados:** `routeTree.gen.ts` (pelo `tsr generate`) e `types.gen.ts` (pelo `openapi-typescript`).

```mermaid
flowchart TB
    rt["routes/<br/><i>screens</i>"] --> hk["api/*.ts<br/><i>TanStack Query hooks</i>"]
    hk --> cl["api/client.ts<br/><i>fetch + auth + errors</i>"]
    cl --> tp["api/types.gen.ts<br/><i>generated from OpenAPI</i>"]
    cl --> be(["backend /api/v1/"])
    cl --> rf["auth/refresh.ts<br/><i>refresh queue</i>"]
    rt --> cp["components/<br/><i>Tailwind</i>"]

    classDef g fill:#fff4e6,stroke:#d97706,color:#7c2d12
    class tp g
```

**Nenhuma rota chama `fetch` direto.** Toda chamada passa por um hook em `api/`. É o que mantém erro, refresh e cache em um lugar só.

## 11. Telas

Sete, e só. Eram quatro; "Modelo de IA" (antes um bloco do Dashboard), "Instituições" e "Relatórios" entraram por decisão da usuária em 25/10/2026.

| Rota | Tela | Conteúdo |
|---|---|---|
| `/login` | Login | E-mail + senha |
| `/` | Dashboard | Os três números de `/reports/summary/` |
| `/reports` | Relatórios | Filtro (período e instituição) + planos de aula + uso por professor + exportação em CSV e Excel |
| `/teachers` | Professores | Tabela + criar/editar + vincular a instituição |
| `/institutions` | Instituições | Tabela + cadastrar, editar, desativar e excluir |
| `/wellbeing` | Bem-estar | Tabela de conteúdos + CRUD + upload de mídia; tabela de categorias (cadastrar, editar, desativar, excluir) |
| `/settings` | Configurações | Seção Modelo de IA: aviso de impacto, provedor em uso + tabela dos cadastrados + cadastrar/editar/ativar/excluir |

> Nenhuma tela nova sem tirar outra. O painel é o único item cujo escopo cresce sem ninguém autorizar.

**Layout.** `_authenticated.tsx` aplica o `AdminLayout` uma vez; cada tela interna renderiza só `PageHeader` + `ContentCard`. O Login fica fora desse layout e usa o `AuthLayout` (`src/components/AuthLayout.tsx`): ilustração à esquerda e formulário à direita.

**Bem-estar.** Cadastro e edição são um formulário dentro do `ContentCard`, no lugar da lista — não diálogo nem rota nova: quem decide o que o cartão mostra é estado local de `wellbeing.tsx`. Depois de cadastrar, a tela fica no formulário em modo edição, porque o upload de mídia exige o módulo já criado.

O formulário tem "Título do link" e "Link (URL)" depois de "Conteúdo (Markdown)". O cliente só confere tamanho, o `https://` e o título junto da URL; o host público só o backend valida ([§4.5](architecture-web-backend-domains-support.md#45-wellbeing)). Com link gravado, "Link salvo" mostra o título e abre a URL em nova aba. A tabela não mudou.

Abaixo da lista, no mesmo cartão, fica a tabela "Categorias": cadastro e edição em diálogo, desativação e exclusão com confirmação, no modelo de Instituições. Ela recebe as categorias já carregadas pela tela, porque carregando e erro dessa busca já aparecem na lista de conteúdo. Sem paginação: `DataTable` sem `onPaginationChange` não mostra a barra.

**Instituições.** Tabela paginada (`useInstitutionList`, chave `institutionList`, página na URL) e diálogos de cadastro e edição (nome e status, que também reativa). Por linha: editar, desativar (só na ativa) e excluir — o botão aparece sempre e o backend recusa quando há professor vinculado, com a mensagem mostrada na confirmação. Desativar não afeta os professores já vinculados; o select do vínculo esconde as inativas. O vínculo continua no diálogo de Professores, que também cadastra e lista embaixo as instituições a que o professor já está vinculado (inativa marcada como "desativada"); a chave base `institutions` invalida o select do vínculo e a tabela juntos.

**Relatórios.** Filtro e página na URL (`?start=&end=&institution=&page=`); sem data na URL vale `defaultReportPeriod()` (últimos 30 dias, hoje incluído). Data final antes da inicial não busca nem exporta. `LessonPlanReportSection` mostra cinco `StatCard` (`headingLevel="h3"`) e as tabelas `BreakdownTable` por disciplina e série, sem paginação; "Uso por professor" é `DataTable` paginada pelo servidor. O arquivo sai por `apiClient.download` (Bearer e refresh iguais aos do JSON, `Accept` do formato pedido, `?file_type=csv|xlsx`) e `lib/download.ts`; o nome vem do `Content-Disposition`, exposto por `CORS_EXPOSE_HEADERS`.

**Dashboard.** `success_rate` chega do backend já em percentual (0–100, uma casa decimal); a tela só formata em pt-BR.

**Configurações.** A rota `settings.tsx` (antes `ai-models.tsx`, renomeada em 01/11/2026) fica na base do menu lateral, acima de "Sair", e traz a seção Modelo de IA com um aviso fixo de impacto no aplicativo. Segue o formato de Professores: "Adicionar modelo" no `PageHeader` e a página da tabela na URL (`?page=`). A tela não existe no Figma ([`frontend-design-guidelines.md`](../frontend-design-guidelines.md) §7).

- **Hooks** (`api/ai-providers.ts`): `useAIProviders`, `useAIProviderModels`, `useCreateAIProvider`, `useUpdateAIProvider`, `useDeleteAIProvider`, `useActivateAIProvider` e `useTestAIProvider`. Só o teste não invalida cache, porque não muda nada no servidor (chaves na §12.4).
- **Cartão "Em uso"** e tabela "Modelos cadastrados" (`DataTable`, paginada). A API lista o ativo primeiro (`architecture-web-backend-api.md` §6.1), então o cartão lê o ativo da página 1, seja qual for a página aberta na tabela.
- **Ações por linha:** "Editar" em todos; "Ativar" e "Excluir" só nos inativos, porque o backend recusa excluir o ativo. Excluir pede confirmação (`ConfirmDestructiveDialog`); ativar não pede.
- **Cadastro:** "Cadastrar" salva o provedor inativo e o diálogo continua aberto em modo edição. "Testar conexão" (`/test/`) e o select de modelos (`/models/`) usam os dados salvos e só funcionam depois disso — o mesmo motivo do Bem-estar com o upload.
- **Edição:** com alteração não salva, o botão de teste vira "Salvar e testar" (`PATCH` e depois `/test/`). Chave em branco mantém a atual: o `PATCH` vai sem `api_key`.
- **Modelo:** select com a lista de `/models/` e campo livre de reserva ("Outro modelo…", lista vazia ou falha ao listar). `/models/` não repete em erro: cada tentativa espera o provedor por até 10 s.
- **Tipo e "Avançado":** trocar o tipo preenche a URL padrão só se a atual estiver vazia ou ainda for a padrão do tipo anterior. Os opcionais ficam em "Avançado" (`Collapsible`), que abre sozinho quando o erro cai num deles.

**Todo texto visível é em português.** Só o código é em inglês.

## 12. Regras do frontend

### 12.1 TanStack Start não é um segundo backend

TanStack Start suporta *server functions*. É tentador resolver alguma coisa ali — "só esse endpoint, é mais rápido".

**Não fazer.** Toda regra de negócio e todo acesso a dado vive no Django. Se o frontend passar a ter lógica de servidor:

- passam a existir duas fontes de verdade e duas camadas de autorização;
- o app mobile não enxerga essa lógica, e os dois clientes divergem;
- o deploy deixa de ser um artefato estático e vira mais um runtime para pedir à infraestrutura.

**Regra:** o frontend é cliente. O que ele faz no servidor é, no máximo, servir arquivo estático.

**Decisão: modo SPA, sem Nitro.** `vite.config.ts` usa `tanstackStart({ spa: { enabled: true } })` e o plugin `nitro` foi removido. Porquê: o token vive em `localStorage` (§12.3), que não existe no servidor, e o artefato passa a ser estático.

- `dist/client/` é o que se publica; o shell fica em `_shell.html`. `dist/server/` só serve para prerenderizar o shell e não é publicado.
- O host estático precisa redirecionar toda rota para `/_shell.html` (alternativa: `spa.prerender.outputPath: "/index"`). Escolha adiada até a infraestrutura de produção ser definida (§18).

### 12.2 Tipos gerados, não escritos

```json
{
  "scripts": {
    "gen:api": "openapi-typescript http://localhost:8000/api/v1/schema/ -o src/api/types.gen.ts"
  }
}
```

`types.gen.ts` é **commitado** e **nunca editado à mão**. Se o backend mudar um campo, `bun run gen:api` e o TypeScript aponta cada lugar quebrado.

### 12.3 Autenticação no browser

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant P as React panel
    participant S as localStorage
    participant A as API

    U->>P: email + password
    P->>A: POST /auth/token/
    A-->>P: access + refresh
    P->>S: store pair
    P->>U: redirect to /

    Note over P,A: normal call
    P->>A: GET /teachers/ + Bearer
    A-->>P: 200

    Note over P,A: access expired
    P->>A: GET /teachers/ + Bearer
    A-->>P: 401
    P->>P: hold new calls, enqueue them
    P->>A: POST /auth/token/refresh/
    alt refresh valid
        A-->>P: new pair
        P->>S: update
        P->>A: replay queued calls
    else refresh invalid
        A-->>P: 401
        P->>S: clear
        P->>U: back to /login
    end
```

**Fila de refresh é obrigatória.** Se a tela dispara três requisições e as três tomam 401 juntas, sem fila são três refreshes concorrentes — e com `ROTATE_REFRESH_TOKENS` ativo, o primeiro invalida os outros dois e o usuário é deslogado sem motivo aparente. Difícil de reproduzir, trivial de prevenir.

**Decisões de comportamento (Fase 1):**

- Num `401`, o `client.ts` espera o refresh já em andamento, reenvia direto se outra chamada já trocou os tokens, ou dispara um único refresh.
- Refresh que falha por rede ou 5xx **não** encerra a sessão; só uma recusa 4xx do backend encerra.
- A guarda (`_authenticated.tsx`) consulta `GET /auth/me/`; `role` diferente de `ADMIN` encerra a sessão e manda para `/login?reason=forbidden`, que mostra a mensagem em pt-BR.
- Logout: o corpo do `POST /auth/logout/` leva o refresh token lido **no momento do envio** — se um refresh rotacionou o par no meio, revogar o token antigo deixaria o novo válido.
- O evento `storage` do browser propaga o logout para as outras abas.

**Onde guardar o token — trade-off assumido.** `localStorage`, com a limitação registrada: acessível por JavaScript, logo vulnerável a XSS. A alternativa correta — cookie `httpOnly` — exige, com origens separadas, CORS com credenciais e proteção CSRF, o que não cabe no escopo. **Mitigação:** access token de 30 minutos, nada de `dangerouslySetInnerHTML`, dependências atualizadas.

### 12.4 Estado — TanStack Query

```ts
const teachers = ["teachers"] as const
const wellbeingModules = ["wellbeing", "modules"] as const
const aiProviders = ["ai", "providers"] as const

export const queryKeys = {
	me: ["auth", "me"] as const,
	teachers,
	teacherList: (params: { page: number; pageSize: number }) =>
		[...teachers, params] as const,
	institutions: ["institutions"] as const,
	wellbeingCategories: ["wellbeing", "categories"] as const,
	wellbeingModules,
	wellbeingModuleList: (params: { page: number; pageSize: number }) =>
		[...wellbeingModules, "list", params] as const,
	wellbeingModuleDetail: (id: string) =>
		[...wellbeingModules, "detail", id] as const,
	reportSummary: ["reports", "summary"] as const,
	aiProviders,
	aiProviderList: (params: { page: number; pageSize: number }) =>
		[...aiProviders, "list", params] as const,
	aiProviderModels: (id: string | undefined) =>
		[...aiProviders, "models", id] as const,
}
```

- Uma chave por recurso, exportada de um lugar só — chave inline duplicada é cache que não invalida.
- Chave com parâmetro deriva da base (`teacherList`, `wellbeingModuleList`, `wellbeingModuleDetail`, `aiProviderList`, `aiProviderModels`): invalidar `teachers`, `wellbeingModules` ou `aiProviders` invalida todas as variações. As mutações de modelo de IA invalidam `aiProviders` inteiro, porque mudar a URL ou a chave muda também a lista de modelos.
- Toda mutação invalida a chave que afeta, no `onSuccess`.
- `useState` só para o que é de fato local: modal aberto, campo de busca, passo do formulário.
- **Retry** (`api/query-client.ts`): query não repete em erro 4xx (resposta definitiva do backend); em rede ou 5xx, até 2 tentativas. Mutation nunca repete.

### 12.5 Paginação

O DRF devolve `{ count, next, previous, results }`. A tabela consome `results` e usa `count` para o total. **Paginação server-side desde o começo** — trocar client-side por server-side depois é reescrever a tela.

### 12.6 Erros do backend nos campos do formulário

O contrato de erro traz `details` por campo. Alimentar direto os campos em vez de mostrar um toast genérico. Custa pouco e é a diferença entre um painel usável e um frustrante.

Erro sem `details` por campo (ex.: `401` de credencial errada no login) aparece como alerta acima do formulário.

### 12.7 Ambiente

```bash
# .env.example
VITE_API_BASE_URL=http://localhost:8000
```

**Decisão: a variável é só o host.** As chaves de `types.gen.ts` já trazem o caminho completo (`/api/v1/...`) e o `client.ts` usa essas chaves direto; terminar a variável em `/api/v1` gera URLs com `/api/v1/api/v1`. Quem tem `.env` local antigo precisa ajustar.

Só variáveis com prefixo `VITE_` chegam ao bundle. **Tudo que chega ao bundle é público** — nunca colocar segredo.

