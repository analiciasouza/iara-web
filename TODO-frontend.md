# TODO — painel web (`apps/frontend`)

Checklist de progresso do painel administrativo, em ordem cronológica. Vai sendo atualizado a cada fase — referência: `architecture-web-frontend.md` (§9–§12), `architecture-web-backend-api.md` §6.1 e `docs/frontend-engineering-guidelines.md`. O backend fica em [`TODO-backend.md`](TODO-backend.md) e a integração real com o LLM em [`TODO-ia.md`](TODO-ia.md).

## Frontend — painel administrativo (Fases 0–4 e o design do painel mesclados em `develop`; Fase 5 em andamento)

Numeração própria do frontend (Fase 0 a 5), independente das fases 1–6 do backend ([`TODO-backend.md`](TODO-backend.md)). Uma fase = uma branch `feature/*` a partir de `develop` = um PR. Cada fase só começa com a anterior mesclada. Toda fase termina com `biome ci`, `tsc --noEmit`, `bun run build` e `vitest run --coverage` (≥ 90% no código novo) verdes. Referência: `architecture-web-frontend.md` (§9–§12) e `architecture-web-backend-api.md` §6.1, `docs/frontend-engineering-guidelines.md`.

**Pré-requisitos (antes da Fase 0)**
- [x] PR da branch `feature/frontend-agents` (agente e skills de frontend) mesclado em `develop` — [PR #10](https://github.com/analiciasouza/iara-web/pull/10)
- [x] `architecture-web.md` §6.1 com as rotas de mídia de bem-estar (`/wellbeing/modules/{id}/media/`), que o backend já expõe
- [x] Backend rodando em `:8000` com um usuário admin (`python manage.py createsuperuser` já cria com `role=ADMIN`), para `gen:api` e teste manual

### Frontend Fase 0 — Setup inicial (concluída, branch `feature/frontend-setup`, [PR #11](https://github.com/analiciasouza/iara-web/pull/11) — mesclada em `develop`)
- [x] `bun install`; adicionados `@tanstack/react-query` 5.104, `@tanstack/react-table` 9.2 (API difere da v8), `react-hook-form` 7.89, `zod` 4.6, `@hookform/resolvers` 5.9; dev: `openapi-typescript` 7.13, `vitest` 5.0, `@vitest/coverage-v8`, `@testing-library/react` 16, `@testing-library/dom`, `@testing-library/user-event`, `@testing-library/jest-dom`, `jsdom`
- [x] Scripts `test` e `test:watch` no `package.json`; `vitest.config.ts` separado, com `jsdom` e limite de cobertura de 90% (fora `routeTree.gen.ts` e `types.gen.ts`)
- [x] Passo `bunx vitest run --coverage` no job `frontend` do `.github/workflows/ci.yml`, entre o typecheck e o build
- [x] TanStack Start em modo SPA, plugin `nitro` removido; decisão registrada em `architecture-web.md` §12.1
- [x] `.env.example` com `VITE_API_BASE_URL` (valor corrigido na Fase 1 para só o host, `http://localhost:8000`)
- [x] Conteúdo de exemplo do template removido (`about.tsx` apagado, `Header`/`Footer`/`index` limpos, placeholder do Dashboard)
- [x] `bun run gen:api` gerando `src/api/types.gen.ts`
- [x] `biome ci`, `tsc --noEmit` e `bun run build` verdes; `vitest` — 7 testes em 2 arquivos, 100% de cobertura
- [x] Docs atualizados: `architecture-web.md` §9, §12.1 e §14; `docs/ci-cd.md`; `docs/frontend-engineering-guidelines.md` (seção Testes e comandos)
- [x] Commit e push de `feature/frontend-setup`
- [x] `coverage` no `apps/frontend/.gitignore` (saída do `vitest --coverage` não entra em commit)
- [x] PR `feature/frontend-setup` → `develop` — [PR #11](https://github.com/analiciasouza/iara-web/pull/11), mesclado

**Histórico da branch:** as mensagens de dois commits de `feature/frontend-agents` foram reescritas para o padrão Conventional Commits, mas um merge posterior com a branch remota trouxe de volta os commits originais — `feature/frontend-setup` tem os dois históricos, com o mesmo conteúdo. Decisão: não reescrever de novo; os PRs de `feature/frontend-agents` e `feature/frontend-setup` devem ser mesclados com **squash and merge**, para o histórico duplicado não chegar à `develop`.

**Decisões:** SPA sem Nitro (token em `localStorage` não existe no servidor; build vira `dist/client/` estático — redirecionamento para `/_shell.html` adiado até a infraestrutura de produção); `dangerouslySetInnerHTML` do `__root.tsx` trocado por `public/theme-init.js`.

**Pendências sinalizadas na Fase 0 (não decididas sozinho):**
- [x] Fins de linha: `.gitattributes` na raiz com `* text=auto eol=lf` — o checkout sai em LF mesmo com `core.autocrlf=true` no Windows, e o Biome para de acusar CRLF (o índice já estava em LF; nenhum arquivo foi renormalizado)
- [x] `CLAUDE.md` atualizado: tabela de comandos sem "stack a adicionar" para o `vitest`; árvore do monorepo e "Estado atual" refletindo backend e `apps/ia` implementados e o frontend na Fase 0
- [ ] `router.test.tsx` usa `vi.mock("@tanstack/react-devtools")` (o pacote quebra fora do browser); alternativa é um alias global no `vitest.config.ts`

### Frontend Fase 1 — Camada de API, autenticação e Login (concluída, branch `feature/frontend-auth`, [PR #12](https://github.com/analiciasouza/iara-web/pull/12) — mesclada em `develop`)
- [x] `src/api/client.ts` — único ponto de HTTP, tipado por `types.gen.ts`, Bearer, `FormData` sem forçar `Content-Type`, envelope de erro traduzido para `ApiError` (`src/api/errors.ts`)
- [x] Prefixo `/api/v1` duplicado resolvido — decisão da usuária: `VITE_API_BASE_URL` é só o host e o `client.ts` usa os caminhos completos de `types.gen.ts`; `.env` local antigo terminado em `/api/v1` precisa ser trocado
- [x] `src/auth/storage.ts` (`localStorage`, logout sincronizado entre abas), `src/auth/refresh.ts` (fila: um único refresh para vários `401`), `src/auth/session.ts`, `src/auth/auth-context.tsx`
- [x] `src/api/auth.ts`, `src/api/query-keys.ts`, `src/api/query-client.ts` e `QueryClientProvider` no `__root.tsx`
- [x] Primitivos base no padrão shadcn (`button`, `input`, `label`, `form`) e `src/lib/form-errors.ts`
- [x] Rota `/login` (e-mail + senha, erro de `details` no campo); guarda `_authenticated.tsx` manda para `/login` sem sessão e recusa usuário com `role` diferente de `ADMIN`
- [x] Layout autenticado com navegação entre as telas e botão de sair (`POST /auth/logout/`); rotas placeholder `/teachers` e `/wellbeing` (decisão da usuária) até as Fases 3–4
- [x] `biome ci`, `tsc --noEmit`, `bun run build` e `vitest run --coverage` verdes no PR #12 — 87 testes, 99,68% das linhas e 99,41% dos branches
- [x] `architecture-web.md` dividido em 7 arquivos `architecture-web-*.md` (commit `68d1592`) — **regrediu depois**, ver [Pendências de documentação](#pendências-de-documentação)
- [x] PR `feature/frontend-auth` → `develop` — [PR #12](https://github.com/analiciasouza/iara-web/pull/12), mesclado

**Decisões de comportamento:** query não repete em 4xx e tenta até 2 vezes em rede/5xx; mutation nunca repete; refresh que falha por rede/5xx não encerra a sessão, só recusa 4xx encerra (`architecture-web-frontend.md` §12.3–§12.4).

### Frontend — Design do painel (concluída, branch `feature/frontend-design-skills`, [PR #13](https://github.com/analiciasouza/iara-web/pull/13) — mesclada em `develop`)
- [x] `docs/frontend-design-guidelines.md` e as skills de interface do agente `frontend` (`figma-to-code`, `design-tokens`, `ui-states`, `ui-accessibility`)
- [x] Skill `iara-ui` (`.claude/skills/iara-ui/`) — tokens, layout, componentes e as 4 telas, conferidos contra `types.gen.ts`
- [x] Docs alinhados a "quatro telas": `prd.md` §5, `architecture-web.md` §9.1/§11 e `CLAUDE.md`

**Decisões:** o nome do produto no painel é IARA; criar/editar professor em diálogo na própria `/teachers`, sem tela de perfil; categoria do módulo de bem-estar em select (trocada por botões de opção na Fase 4); sem tema escuro; rodapé com a marca CESMAC/CITEC. Pendências de design completas em `.claude/skills/iara-ui/references/screens.md`.

### Frontend Fase 2 — Dashboard (concluída, branch `feature/frontend-dashboard`, [PR #14](https://github.com/analiciasouza/iara-web/pull/14) — mesclada em `develop`)
- [x] `src/api/reports.ts` — `useReportSummary` (`GET /reports/summary/`)
- [x] Rota `/` com os três números (`active_teachers`, `lesson_plans_generated`, `success_rate`) em `StatCard`, estados de carregando e erro
- [x] Tokens do design em `src/styles.css` no lugar dos tokens do *template*; tema escuro, `ThemeToggle` e `theme-init.js` removidos (decisão da usuária: entra nesta fase)
- [x] `AdminLayout` (`Sidebar`, `Topbar`, `PageHeader`, `ContentCard`, `AppFooter`) no lugar do `AppHeader`; `/teachers` e `/wellbeing` seguem placeholder dentro do layout novo
- [x] `lucide-react` 1.52 como única biblioteca de ícones (decisão da usuária)
- [x] `tsc --noEmit` e `vitest run --coverage` verdes — 108 testes em 22 arquivos, 99,67% das linhas e 99,38% dos branches
- [x] `biome ci` e `bun run build` verdes no CI do PR — não rodam na máquina de desenvolvimento: o Device Guard da organização bloqueia `biome.exe` e o binding nativo usado pelo Vite
- [x] PR `feature/frontend-dashboard` → `develop` — [PR #14](https://github.com/analiciasouza/iara-web/pull/14), mesclado
- [ ] Conferência visual da tela contra o design — o dev server depende do mesmo binding bloqueado

**Pendências de design sinalizadas na Fase 2 (não decididas sozinho):**
- [ ] Valor provisório de `muted` em `styles.css` — o design não traz o valor exato; `foreground` e `input` foram confirmados no Figma na Fase 4
- [x] Contraste de `#0D9488` com branco (~3,7:1) — resolvido na Fase 5: `primary` escurecido para `#0f766e` (~5,5:1)
- [ ] SVG do logo CESMAC/CITEC — o rodapé usa o nome em texto; o logotipo IARA está no Login e, desde 25/10/2026, no topo do `Sidebar`
- [ ] Nome do admin na `Topbar` — mantido da Fase 1, não está no design
- [ ] Rótulos, descrições e ícones dos três números — não desenhados; "Planos de aula gerados" conta todos os planos solicitados, inclusive pendentes e com falha
- [x] Login no `AuthLayout` do design (ilustração, logotipo e ícones nos campos) — feito na Fase 5

### Frontend Fase 3 — Professores (concluída, branch `feature/frontend-teachers`, [PR #16](https://github.com/analiciasouza/iara-web/pull/16) — mesclada em `develop`)
- [x] `src/api/teachers.ts` e `src/api/institutions.ts` — listar, criar, editar/desativar, vincular por e-mail; chaves `teacherList(params)` e `institutions` em `queryKeys`
- [x] Primitivos `dialog`, `alert-dialog`, `select` e `table` em `src/components/ui/`, sobre `@radix-ui/react-dialog` 1.2, `@radix-ui/react-alert-dialog` 1.1 e `@radix-ui/react-select` 2.3; `DataTable` (`@tanstack/react-table` 9, paginação no servidor), `ConfirmDestructiveDialog`, `FormActions`, `StatusNotice`
- [x] Rota `/teachers` — tabela paginada no servidor (página na URL, `?page=`), criar e editar em diálogo, desativar com confirmação, reativar pela edição, vínculo a instituição como ação de linha
- [x] Cadastro de instituição (`POST /institutions/`) dentro do diálogo de vínculo, como opção "Cadastrar nova instituição" (decisão da usuária)
- [x] `tsc --noEmit` e `vitest run --coverage` verdes — 183 testes em 32 arquivos, 99,79% das linhas e 99,22% dos branches; nenhum arquivo novo abaixo de 90%
- [x] `biome ci` e `bun run build` verdes no CI do PR #16 — não rodam na máquina de desenvolvimento (Device Guard); o primeiro CI falhou em três apontamentos de formatação do Biome, corrigidos no commit `style(frontend)` seguinte
- [ ] Conferência visual contra o design — a tela foi feita pela transcrição da skill `iara-ui`, sem abrir o frame (`docs/design/iara-design.pdf` não está no repositório)
- [x] `architecture-web-frontend.md` §9 e §10 com as dependências Radix e os arquivos novos
- [x] PR `feature/frontend-teachers` → `develop` — [PR #16](https://github.com/analiciasouza/iara-web/pull/16), mesclado (merge `4077b62`)

**Schema OpenAPI corrigido nesta branch** (ver [Pendências do backend](TODO-backend.md#pendências-do-backend)): `types.gen.ts` regenerado e `src/api/institutions.ts` sem contorno — o corpo do vínculo e o `id` da instituição criada vêm tipados do schema.

**Pendências sinalizadas na Fase 3 (não decididas sozinho):**
- [ ] `POST /teachers/` é idempotente por e-mail: e-mail já cadastrado devolve 201 com a conta antiga e a tela mostra "cadastrado" — decisão de backend/produto
- [ ] Rótulo "Salvar alterações" também no diálogo de cadastro, como em `screens.md` — confirmar
- [ ] Não desenhados, feitos no padrão do projeto: paginação ("Página X de Y", 20 por página), faixa de confirmação de sucesso acima da tabela, ícone da ação de vínculo, token `overlay` do diálogo
- [ ] Select de instituições limitado a 100 (teto de `page_size`, sem busca) e sem distinguir instituição inativa
- [ ] `?page=` além do total cai no estado de erro (404 do backend), não volta sozinha à página 1
- [ ] `testTimeout` de 20 s e `asyncUtilTimeout` de 10 s: a bateria passou a estourar o limite padrão de forma intermitente nesta máquina; alternativa é limitar workers

### Frontend Fase 4 — Bem-estar (implementada e ajustada ao Figma, branch `feature/frontend-wellbeing`, [PR #17](https://github.com/analiciasouza/iara-web/pull/17) — mesclada em `develop` em 13/10/2026)
A primeira versão saiu da transcrição da skill `iara-ui`; depois a usuária forneceu o Figma ("Modelo base p/ gerenciador web", frames "Contúdo", "adc conteudo", "editar", "Excluir conteúdo") e decidiu os ajustes abaixo. Detalhe visual em `.claude/skills/iara-ui/references/`.

- [x] `src/api/wellbeing.ts` — categorias, lista paginada e detalhe de módulo, criar, editar, excluir, enviar mídia (`multipart` só com `kind` e `file`) e remover mídia; chaves `wellbeingCategories`, `wellbeingModuleList(params)` e `wellbeingModuleDetail(id)` em `queryKeys`
- [x] Rota `/wellbeing` — "Lista de conteúdo" paginada no servidor (`?page=`), colunas Título / Categoria / Visibilidade / Ações, células com o rótulo em negrito antes do valor; botão "Cadastrar conteúdo" com o ícone `UserPlus` do frame; excluir em `ConfirmDestructiveDialog` "Deletar conteúdo". Título da página e item de menu seguem "Bem-estar"
- [x] Cadastro e edição em formulário dentro do cartão, no lugar da lista (`ModuleForm.tsx`; estado local da rota, sem rota nova; `ModuleDialog.tsx` removido). Depois de cadastrar, a tela fica no formulário em modo edição para liberar os anexos
- [x] Campos do formulário: Título, Resumo, Conteúdo (Markdown), Categoria em botões de opção (`ui/radio-group.tsx` sobre `@radix-ui/react-radio-group` 1.5, dependência nova), Visibilidade em select de pílula ("Publicado"/"Rascunho", cinza no cadastro e verde na edição) e Posição — Resumo, Conteúdo e Posição não estão no Figma e foram mantidos
- [x] Campo lavanda com rótulo visível acima como estilo único, nos primitivos `input`, `textarea` e gatilho do `select` — vale também para Login e Professores; o estilo "contorno" deixou de existir. O Figma põe o nome dentro do campo; o rótulo acima foi escolhido por acessibilidade
- [x] Anexo com envio direto: o upload começa ao escolher ou soltar o arquivo, sem "Tipo", "Legenda" nem botão; `kind` deduzido do MIME em `media-file.ts` (outro tipo é recusado com mensagem). Lista com ícone do tipo (`src/assets/`), nome do arquivo (último segmento da URL de `file`) e "Enviado dia dd/mm/aaaa"
- [x] Tokens confirmados no Figma em `src/styles.css`, com efeito no painel inteiro: `--foreground` `#1e1e1e`, `--destructive` `#e00808`, `--input` `#d3d3d3`, `--muted-foreground` `#8b8b8b`; novos `--secondary`, `--label`, `--text-field` e as duas sombras de campo (tabela em `tokens.md`)
- [x] Variantes novas: `select` (`field`, `filled-secondary`, `filled-primary`), `Label` (`field`, `option`), `Button` (`wide`, `icon-lg`), `FormActions` (`variant="page"`, além do `formId`); `getApiErrorSummary` em `lib/form-errors.ts`; `cn()` com `extendTailwindMerge` para as escalas novas
- [x] `tsc --noEmit` e `vitest run --coverage` verdes — 277 testes em 38 arquivos, 99,85% das linhas e 99,46% dos branches; arquivos novos e alterados em 100%, exceto `LinkInstitutionDialog.tsx` (96% de branches, lacuna anterior)
- [x] `biome ci` e `bun run build` da primeira versão verdes no CI do PR #17
- [x] `biome ci` e `bun run build` do ajuste ao Figma verdes no CI do PR #17 (não rodam localmente, Device Guard); o primeiro CI falhou em três apontamentos de formatação do Biome, corrigidos no commit `style(frontend)` seguinte
- [ ] Conferência da tela rodando no navegador contra os frames — a comparação foi feita pelo código e pelas imagens exportadas do Figma
- [x] `architecture-web-frontend.md` §9–§11 e a skill `iara-ui` (`tokens.md`, `components.md`, `screens.md`) atualizados; PR #17 mesclado em `develop`

**Pendências abertas na Fase 4 (não decididas sozinho):**
- [ ] Ícone de vídeo na lista de anexos: o Figma não tem; usa `Video` do lucide
- [ ] "Texto claro" `#fbfbfb` do Figma não aplicado; `--primary-foreground` segue `#ffffff`, a confirmar
- [x] Contraste abaixo do WCAG AA — resolvido na Fase 5: `input` `#858585` (3,4:1), `muted-foreground` `#6b6b6b` (5,3:1) e `primary` `#0f766e` (pílula verde a 5,0:1)
- [ ] Diferenças que restaram do frame: diálogo de exclusão sem o "×" e sem senha; linhas da tabela em 16px (frame ~14px; tabela compartilhada com Professores); "Cancelar" do rodapé em semibold
- [ ] Não desenhados, feitos no padrão do projeto: "Voltar para a lista" nos estados sem categoria/carregando/erro do formulário, confirmação "Remover anexo", estados vazio/carregando/erro, paginação e progresso do upload
- [x] Ícone `UserPlus` de "Cadastrar conteúdo" trocado por `Plus` na Fase 5
- [ ] Continuam da primeira versão: categorias limitadas às 100 primeiras (teto de `page_size`) e sem endpoint para criá-las pelo painel; excluir a única linha de uma página > 1 volta para a página anterior (o backend devolve 404 para página que deixou de existir)

### Frontend Fase 5 — Fechamento (em andamento, branch `chore/frontend-wrap-up`)
- [x] Teste manual ponta a ponta contra o backend local — Login, refresh expirado, Dashboard, Professores, Bem-estar (cadastro, anexos, edição, exclusão) e sair aprovados pela usuária em 23/10/2026. Ambiente: banco `iara` criado no Postgres 18 da porta 5432 (`.env` local ajustado), sem Redis (só o Celery usa); categorias de bem-estar criadas pelo Django admin, porque não havia seed nem tela para isso (a tela veio depois, em `feature/wellbeing-categories-admin`)
- [x] Aviso "Salve o conteúdo para adicionar anexos." no cadastro de conteúdo, no lugar da área de anexos (não desenhado; achado do teste manual: a área só aparece depois do primeiro salvamento)
- [x] Revisão de acessibilidade (foco, teclado, rótulos) e de textos em pt-BR, pelo código das 4 telas. Decidido pela usuária: título da aba "IARA — Painel administrativo"; "Cadastrar" no diálogo de cadastro de professor; "Excluir" no lugar de "Deletar"; `Plus` em "Cadastrar conteúdo"; tokens escurecidos para o WCAG AA (`tokens.md`)
- [x] Login no `AuthLayout` do Figma (frame "Login", node `1:2`): ilustração e logotipo em `src/assets/`, ícones nos campos, botão "Mostrar senha", token `text-auth-title`; `src/assets` fora do Biome (SVG exportado não é código). Conferido no navegador pela usuária: igual ao Figma
- [x] `apps/frontend/README.md` reescrito em pt-BR com o fluxo de dev; este TODO e o `CLAUDE.md` atualizados. `biome ci`, `tsc`, `vitest` (278 testes, 99,86% das linhas) e `bun run build` verdes localmente

### Link externo nos módulos de bem-estar

Implementado com o backend na branch `feature/wellbeing-external-link`, [PR #27](https://github.com/analiciasouza/iara-web/pull/27) — em revisão. Regra do link em [`TODO-backend.md`](TODO-backend.md#link-externo-nos-módulos-de-bem-estar).

- [x] `ModuleForm.tsx` com "Título do link" e "Link (URL)" depois de "Conteúdo (Markdown)", no campo lavanda, com a dica "Opcional. Ex.: um vídeo do YouTube. Use um endereço https://"; os dois vazios removem o link
- [x] Validação no cliente (zod): tamanho, `https://` e título junto da URL; o host público só o backend confere, e o erro dele chega ao campo por `error.details`
- [x] Com link gravado, "Link salvo: <título>" abaixo do campo, abrindo em nova aba; a tabela da lista não mudou
- [x] Não desenhado no Figma, feito no padrão do projeto — registrado em `frontend-design-guidelines.md` e em `screens.md` da skill `iara-ui`; se o Figma ganhar o frame, ele vence
- [x] `types.gen.ts` regenerado; 10 testes em `src/routes/-wellbeing-link.test.tsx`; `biome ci`, `tsc --noEmit` e `vitest run --coverage` verdes — 99,89% das linhas
- [x] `architecture-web-frontend.md` atualizado no mesmo commit

### Categorias de bem-estar

Decisão da usuária em 26/10/2026, branch `feature/wellbeing-categories-admin`. Antes, as categorias só eram criadas pelo Django admin.

- [x] Backend: `POST`, `PATCH` e `DELETE` em `/wellbeing/categories/` (admin); nome repetido sem diferenciar maiúscula e exclusão com módulo vinculado recusados com `VALIDATION`. Professor deixa de receber módulo de categoria inativa
- [x] Tabela "Categorias" abaixo da lista de conteúdo, com Status; cadastro e edição (nome e status) em diálogo, "Desativar categoria" e "Excluir categoria" com confirmação — padrão do projeto, sem frame no Figma
- [x] `types.gen.ts` regenerado; testes em `src/routes/-wellbeing-categories.test.tsx`
- [ ] PR #27 mesclado em `develop`

### Tela "Modelo de IA" (branch `feature/ai-models-page`)

- [x] Bloco "Modelo de IA" saiu do Dashboard e virou a rota `/ai-models`, com item no menu lateral (ícone `Bot`). Exceção à regra "nenhuma tela nova sem tirar outra", aprovada pela usuária em 25/10/2026: o painel passa a ter cinco telas
- [x] "Adicionar modelo" no `PageHeader` e página da tabela na URL (`?page=`), como em Professores
- [x] Testes movidos para `-ai-models.test.tsx` e `-ai-models-form.test.tsx`; docs (`prd.md` §5, `CLAUDE.md`, `AGENTS.md`, `architecture-web-frontend.md` §11, skill `iara-ui`) atualizados

### Tela "Instituições" (branch `feature/institutions-page`)

- [x] Rota `/institutions`, com item no menu lateral (ícone `Building2`). Sexta tela, aprovada pela usuária em 25/10/2026
- [x] Tabela paginada no servidor (página na URL) e "Cadastrar instituição" em diálogo. O vínculo com o professor continua em Professores
- [x] Ações por linha: editar (nome e status, que reativa), desativar com confirmação e excluir com confirmação (recusa do backend mostrada no diálogo quando há professor vinculado). O select do vínculo em Professores esconde as inativas
- [x] Testes em `-institutions.test.tsx`; menu em `-authenticated.test.tsx`; select sem inativas em `-teachers-link.test.tsx`
**Turma:** não há cadastro. É a série/ano (`grade`) que o professor já informa na geração do plano (decisão da usuária, 25/10/2026)

### Tela "Relatórios" (branch `feature/reports-page`)

- [x] Rota `/reports`, com item no menu logo depois do Dashboard (ícone `BarChart3`). Sétima tela, aprovada pela usuária em 25/10/2026
- [x] Filtro de período (padrão: últimos 30 dias) e instituição, na URL; período inválido não busca nem exporta
- [x] Planos de aula: cinco números e tabelas por disciplina e série. Uso por professor: tabela paginada pelo servidor
- [x] "Exportar CSV" e "Exportar Excel" nos dois relatórios (`apiClient.download` + `lib/download.ts`)
- [x] Testes em `-reports.test.tsx`, `client.test.ts`, `report-period.test.ts` e `format.test.ts`; menu em `-authenticated.test.tsx`

### Capa e upload do bem-estar (branch `feature/wellbeing-cover-upload`)

- [x] Capa no formulário de conteúdo salvo (`ModuleCoverSection`): prévia 16:9, envio com confirmação, troca e remoção com confirmação; coluna "Capa" com miniatura na lista
- [x] Anexos: vários arquivos de uma vez, enviados em fila com "Enviando <nome> (1 de 3)…"; recusa por arquivo, sem derrubar os outros; limites de tamanho conferidos antes do envio e descritos na área
- [x] Lista de anexos com miniatura da imagem (ícone do Figma se não carregar), tamanho e número de páginas
- [x] Testes em `-wellbeing-cover.test.tsx`, `-wellbeing-media.test.tsx`, `FileUpload.test.tsx`, `media-file.test.ts`, `format.test.ts` e `api/wellbeing.test.ts`; skill `iara-ui` atualizada
- [x] Formulário compacto: densidade `compact` nos primitivos de campo e no `FileUpload`; "Link externo (opcional)" e "Avançado" (Posição) recolhíveis, abrindo com link salvo ou erro; Categoria e Visibilidade lado a lado; textos de ajuda mais curtos; capa e lista de anexos menores
- [x] Painel um nível menor em todas as telas, exceto o Login (campos, botões, títulos, tabelas, cartões de números com borda e sombra, logo menor, sem "IARA" na barra superior)
- [x] Conferência no navegador, feita pela usuária
- [ ] Levar a capa, o envio múltiplo e a escala menor para o Figma (sem frame)

### Salvar conteúdo de bem-estar de uma vez (branch `feature/wellbeing-single-save`)

Pedido da usuária em 12/11/2026. Só frontend: a API atual atende, sem mudança de contrato.

- [x] Capa e anexos acima do "Salvar" desde o cadastro, sem exigir o primeiro salvamento; arquivos escolhidos ficam numa lista de pendentes ("Anexos a enviar"), removível antes do envio; a capa escolhida tem prévia local
- [x] "Salvar" encadeia criar/editar o conteúdo → enviar a capa → enviar cada anexo, com progresso ("Enviando <nome> (2 de 3)…") acima do rodapé; na edição, arquivo novo também só sobe no "Salvar" (`use-module-save.ts`)
- [x] Falha parcial: o conteúdo fica salvo e o formulário segue aberto em modo de edição, com alerta e o motivo junto de cada arquivo recusado, que é o único reenviado no próximo "Salvar"
- [x] Select "Tipo de material" (Link, PDF, Imagem, Vídeo) que mostra os campos do tipo: Link → título e URL (substitui a seção recolhível "Link externo"); PDF/Imagem/Vídeo → upload com `accept` e limite daquele tipo, recusando arquivo solto de outro tipo. A capa continua separada (é a imagem do card no app)
- [x] Link segue único por conteúdo (limite do model): com link salvo, a opção vira "Trocar link". Vários links exigiria mudar model e API — escopo novo, não decidido
- [x] Testes de `-wellbeing.test.tsx`, `-wellbeing-cover.test.tsx`, `-wellbeing-media.test.tsx` e `-wellbeing-link.test.tsx` refeitos para o fluxo novo, mais `media-file.test.ts`, `api/wellbeing.test.ts` e `FileUpload.test.tsx`; cobertura de 100% nos arquivos de bem-estar
- [x] `FileUpload` sem `isUploading`/`uploadingLabel`: só escolhe, o progresso fica no formulário
- [x] Skill `iara-ui` atualizada (`screens.md`, `components.md`)
- [ ] Conferência no navegador, feita pela usuária
- [ ] Layout diverge do Figma: atualizar o frame ("Tipo de material", lista a enviar, prévia da capa escolhida, alerta de falha parcial)

## Pendências de documentação

- [ ] `docs/architecture/architecture-web.md` voltou a ser o documento inteiro (1224 linhas, acima do limite de 300) no merge `85bc98e` e convive com os 7 arquivos `architecture-web-*.md` — conteúdo duplicado. Restaurar o índice do commit `68d1592`, levando para os arquivos divididos o que o PR #13 mudou no documento único (§9.1, §10, §11)
- [ ] Nome da rota de layout: o código usa `_authenticated.tsx`; `architecture-web.md` §10 e a skill `iara-ui` (`references/layout.md`) dizem `_admin.tsx` — escolher um e corrigir o outro
- [ ] Branch remota `docs/todo-frontend-status` (2 commits, sem PR, 8 commits atrás de `develop`) — a reconstrução do TODO que ela trazia já foi incorporada; resta nela a troca das referências `professores-ia-web` → `iara-web` (`CLAUDE.md`, `README.md`, `base.py`, docs de arquitetura). Decidir se vira PR ou é apagada
