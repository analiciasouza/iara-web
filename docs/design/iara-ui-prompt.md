Quero que você monte no projeto **somente** uma skill de UI chamada `iara-ui`, com o design do painel administrativo (cores, tipografia, layout, componentes e as 4 telas). O conteúdo base está nos blocos INÍCIO/FIM ao final desta mensagem, extraído do PDF de design (Figma "Modelo base p/ gerenciador web").

## Regras desta tarefa

- **Só a skill.** Crie apenas os arquivos da `iara-ui`. Não altere outras skills, docs, `styles.css`, código, testes nem configurações. Não implemente telas e não instale nada.
- **Nada de git.** Não faça commit, add, stash, branch nem push. Eu reviso e faço o commit.
- **Na dúvida, pare e pergunte.** Se qualquer coisa estiver ambígua, contradizer o projeto ou exigir uma escolha minha, não decida sozinho e não siga em frente: me faça a pergunta, com as opções e a sua recomendação, e espere a resposta.
- **Seja imparcial.** O conteúdo base foi escrito por outra pessoa a partir de imagens; não o trate como verdade. Confira contra o projeto e me diga onde ele está errado, sobrando ou faltando, mesmo que isso contradiga o que eu mandei.
- Valores marcados ⚠️ foram lidos de imagens: mantenha-os marcados como "a confirmar", nunca invente valores.

## Passo 1: análise (somente leitura, sem escrever nada)

1. Descubra onde ficam as 7 skills do agente frontend (`frontend-api-layer`, `query-keys`, `backend-form-errors`, `figma-to-code`, `design-tokens`, `ui-states`, `ui-accessibility`) e onde a `iara-ui` deveria ficar.
2. Compare o conteúdo base com o projeto:
   - caminhos, rotas e pastas citados (ex.: `src/components/ui`, `routes/_admin.tsx`, `src/styles.css`) contra a estrutura real de `apps/frontend` e `docs/architecture/architecture-web.md` (Parte III);
   - endpoints e campos (`/reports/summary/`, professores, bem-estar) contra `src/api/types.gen.ts`;
   - regras contra `docs/frontend-engineering-guidelines.md` e `docs/frontend-design-guidelines.md`;
   - sobreposição com `design-tokens`, `figma-to-code`, `ui-states` e `ui-accessibility`.
3. Me apresente:
   - onde você vai criar a skill;
   - cada divergência encontrada e a correção que você propõe;
   - cada sobreposição com as outras skills e como propõe resolvê-la dentro da `iara-ui` (ex.: apontar para a skill existente em vez de repetir);
   - todas as suas dúvidas.

**Pare aqui e espere minha resposta.**

## Passo 2: criação (só depois que eu aprovar)

Crie a skill com esta estrutura, aplicando apenas as correções que eu aprovei:

- `iara-ui/SKILL.md`
- `iara-ui/references/tokens.md`
- `iara-ui/references/layout.md`
- `iara-ui/references/components.md`
- `iara-ui/references/screens.md`

Se surgir dúvida nova durante a criação, pare e pergunte de novo.

## Passo 3: entrega

Me mostre a lista de arquivos criados, um resumo do que mudou em relação ao conteúdo base e as pendências de design que ficaram abertas. Se você achar que outras skills ou docs deveriam mudar por causa da `iara-ui`, apenas liste a sugestão; não altere. Não faça commit.


===== INÍCIO: iara-ui/SKILL.md =====
---
name: iara-ui
description: Design visual do painel administrativo IARA (cores, tipografia, layout, componentes e as 4 telas). Use antes de criar ou alterar qualquer tela, layout ou componente visual em apps/frontend.
---

# IARA UI: design do painel administrativo

Fonte: Figma "Modelo base p/ gerenciador web" e PDF `docs/design/iara-design.pdf` (páginas 12 a 17). Se o Figma estiver acessível (MCP ou PNGs em `docs/design/`), ele vence esta skill: corrija aqui o que divergir.

## Regras inegociáveis

1. **Só tokens.** Nenhum hex, px solto ou cor do Tailwind padrão (`teal-600`, `red-500`...) em componente. Use as classes geradas pelos tokens de `references/tokens.md` (`bg-primary`, `text-primary-dark`, `rounded-pill`...).
2. **Um layout só.** Toda tela interna usa o `AdminLayout` descrito em `references/layout.md`. Nenhuma tela monta seu próprio menu, cabeçalho ou rodapé.
3. **Componentes antes de telas.** Botão, campo, tabela, modal e cartão vêm de `src/components/ui` (shadcn estilizado com os tokens). Tela não estiliza primitivo na mão.
4. **Escopo de 4 telas**: Login, Dashboard, Professores, Bem-estar. O que o design mostra além disso não é implementado. Ver `references/screens.md`.
5. **Dados vêm da API.** O protótipo mostra o visual; campos, colunas e ações vêm de `src/api/types.gen.ts`. Campo que o protótipo tem e a API não tem não entra.
6. **Textos em pt-BR, sem Lorem ipsum** e sem os erros do protótipo (lista em `references/screens.md`).
7. **Estados sempre**: toda lista e formulário tem carregando, vazio, erro e sucesso.

## Como usar

- Criando ou ajustando tema/cores/fonte → `references/tokens.md`
- Criando uma tela interna ou mexendo no menu/cabeçalho → `references/layout.md`
- Criando ou estilizando um componente → `references/components.md`
- Implementando uma das 4 telas → `references/screens.md`

## Checklist antes de entregar uma tela

- [ ] Usa `AdminLayout` (ou o layout de autenticação, no Login)
- [ ] Nenhum valor visual fora dos tokens (`grep -nE "#[0-9a-fA-F]{3,6}|\[[0-9]+px\]" src/routes src/components` não acha nada novo)
- [ ] Campos e colunas batem com `types.gen.ts`
- [ ] Estados carregando, vazio, erro e sucesso implementados e testados
- [ ] Foco visível, modais com foco preso e Esc, botões só de ícone com `aria-label`
- [ ] Comparado lado a lado com o frame do Figma/PDF em 1440 × 1024

===== FIM: iara-ui/SKILL.md =====

===== INÍCIO: iara-ui/references/tokens.md =====
# Tokens do painel IARA

Status: ✅ = hex escrito no PDF · ⚠️ = lido da imagem, confirmar no Figma.

## Cores

| Token | Valor | Status | Uso |
|---|---|---|---|
| `primary-dark` | `#134E4A` | ✅ | títulos de seção, cabeçalho de tabela, cartão de perfil, texto forte |
| `primary` | `#0D9488` | ✅ | botão principal, item ativo do menu, links, foco |
| `primary-foreground` | `#FFFFFF` | ✅ | texto sobre `primary` e `primary-dark` |
| `primary-soft` | `#E6F4F1` | ⚠️ | cards de destaque, chips |
| `auth-illustration-bg` | `#C9E9EA` | ⚠️ | metade esquerda do Login |
| `background` | `#F2F3FF` | ✅ | fundo atrás do cartão principal; fundo de campos e cards do Dashboard |
| `surface` | `#FFFFFF` | ✅ | cartões, modais, menu lateral |
| `foreground` | `#1F2937` | ⚠️ | texto padrão |
| `muted-foreground` | `#6B7280` | ⚠️ | descrições, placeholders, datas |
| `border` | `#E5E7EB` | ⚠️ | divisórias de tabela e cartões |
| `danger` | `#DC2626` | ⚠️ | Sair, excluir/desativar, escudo do modal, "Cancelar" com contorno |
| `danger-foreground` | `#FFFFFF` | ⚠️ | texto sobre `danger` |
| `overlay` | `#134E4A` a 60% + `backdrop-blur` | ⚠️ | fundo de modal |
| `brand-navy` | azul-marinho do logo | ⚠️ | só no logotipo |

Status de registro (chips): ativo em `primary-soft`/`primary-dark`, inativo em cinza (`background`/`muted-foreground`).

## Tipografia

Fonte: **Inter** ⚠️ (sans-serif geométrica; confirmar no Figma). Fallback `ui-sans-serif, system-ui, sans-serif`.

| Papel | Tamanho / peso | Exemplo |
|---|---|---|
| Título de página | 20px / 600, `primary-dark` | "Gerenciador de usuários" |
| Título de cartão/seção | 16px / 600, `primary-dark` | "Lista de contas cadastradas", "Informações de perfil" |
| Corpo | 14px / 400, `foreground` | linhas de tabela, textos |
| Rótulo de campo | 12px / 500, `foreground` | "Nome Completo" |
| Auxiliar | 12px / 400, `muted-foreground` | descrição da seção, "Máximo de 500 MB por arquivo" |
| Botão | 14px / 600 | "Salvar" |

Tamanhos ⚠️: derivados da proporção dos frames de 1440 px.

## Forma, espaço e sombra

| Token | Valor | Uso |
|---|---|---|
| `radius-pill` | `9999px` | botões, item ativo do menu, chips |
| `radius-card` | `16px` ⚠️ | cartões, modais |
| `radius-field` | `8px` ⚠️ | campos, selects, área de upload |
| `shadow-card` | `0 1px 3px rgb(0 0 0 / 0.08)` ⚠️ | cartões |
| espaçamento | escala de 4px do Tailwind; gutter de 24px entre cartões, 16px dentro de grids de formulário | |
| largura do menu lateral | `240px` ⚠️ | |

Tela de referência: **1440 × 1024**. Não há frames de outras larguras nem de tema escuro: o ThemeToggle existente fica sem tema escuro desenhado até decisão.

## Tailwind v4 (`src/styles.css`)

Substitua os tokens e as classes `demo-*` do template por:

```css
@import "tailwindcss";

@theme {
  --font-sans: "Inter", ui-sans-serif, system-ui, sans-serif;

  --color-primary: #0d9488;
  --color-primary-dark: #134e4a;
  --color-primary-foreground: #ffffff;
  --color-primary-soft: #e6f4f1;        /* confirmar no Figma */
  --color-auth-illustration-bg: #c9e9ea; /* confirmar no Figma */
  --color-background: #f2f3ff;
  --color-surface: #ffffff;
  --color-foreground: #1f2937;          /* confirmar no Figma */
  --color-muted-foreground: #6b7280;    /* confirmar no Figma */
  --color-border: #e5e7eb;              /* confirmar no Figma */
  --color-danger: #dc2626;              /* confirmar no Figma */
  --color-danger-foreground: #ffffff;

  --radius-pill: 9999px;
  --radius-card: 16px;
  --radius-field: 8px;

  --shadow-card: 0 1px 3px rgb(0 0 0 / 0.08);
}
```

Se o shadcn já estiver instalado, mapeie as variáveis dele (`--primary`, `--destructive`, `--ring`, `--radius`...) para estes tokens em vez de manter dois sistemas.

## Acessibilidade de cor

Texto branco sobre `#0D9488` tem contraste de **~3,7:1**: passa AA só para texto grande (≥ 18,66px bold), **não** para o texto de 14px dos botões. Decisão pendente com design: escurecer o fundo dos botões para algo como `#0F766E` (~5,5:1) ou aceitar a exceção. Até lá, siga o Figma e registre a pendência. `#134E4A` com branco passa com folga. Foco: `ring-2 ring-primary ring-offset-2`.

===== FIM: iara-ui/references/tokens.md =====

===== INÍCIO: iara-ui/references/layout.md =====
# Layout do painel IARA

Dois layouts, nada além disso:

- **`AuthLayout`**: só o Login.
- **`AdminLayout`**: Dashboard, Professores e Bem-estar. Implementado uma vez como rota de layout do TanStack Router (ex.: `routes/_admin.tsx` com `<Outlet />`), substituindo o Header/Footer genéricos de `__root.tsx`. O `__root.tsx` fica só com providers.

## AdminLayout (1440 × 1024)

```
┌───────────────┬──────────────────────────────────────────────────────────┐
│ ✦ IARA        │ IARA                                       👤  ◐  🔔     │ ← barra superior
│ Gerenciador   ├──────────────────────────────────────────────────────────┤
│ WEB           │ ┌──────────────────────────────────────────────────────┐ │
│               │ │ Título da página                [ Pesquisar…  🔍 ]   │ │ ← PageHeader
│ ▣ Dashboard   │ │ descrição curta              [ + Cadastrar … ]       │ │
│ ● Professores │ └──────────────────────────────────────────────────────┘ │
│ ▣ Bem-estar   │ ┌──────────────────────────────────────────────────────┐ │
│               │ │                                                      │ │
│               │ │            conteúdo da página (cartão branco)        │ │ ← fundo lavanda
│               │ │                                                      │ │
│               │ └──────────────────────────────────────────────────────┘ │
│ ↦ Sair        │        ✦ © 2026 IARA. Todos os direitos reservados.      │ ← rodapé
└───────────────┴──────────────────────────────────────────────────────────┘
```

### Menu lateral (`Sidebar`)
- Fundo `surface`, largura fixa, altura da tela.
- Topo: logotipo IARA (estrela colorida + nome em `brand-navy`) e "Gerenciador WEB" em texto auxiliar.
- Itens, nesta ordem: **Dashboard** (`/`), **Professores** (`/teachers`), **Bem-estar** (`/wellbeing`). Cada um com ícone de traço fino + rótulo. O design original tem mais itens (Relatórios, Conteúdo, Cadastros, Notificações, Configurações, Logs e Suporte); eles **não** entram.
- Item ativo: pílula `bg-primary text-primary-foreground`. Use `activeProps` do `<Link>` do TanStack Router, nunca estado manual.
- Rodapé do menu: "Sair" com ícone, em `text-danger`. Chama o logout da camada de auth.

### Barra superior (`Topbar`)
- "IARA" à esquerda; à direita, botões só de ícone: perfil, tema, notificações (cada um com `aria-label`). Sem tema escuro desenhado: o botão de tema existe, mas não altere a paleta sem decisão.

### Cabeçalho da página (`PageHeader`)
- Cartão branco com: título (`text-primary-dark`, título de página), descrição curta em auxiliar, campo de pesquisa à direita e, quando a tela tiver, botão de cadastro com contorno `primary` (ex.: "Cadastrar professor").
- Props sugeridas: `title`, `description`, `search?`, `action?`. A pesquisa escreve no search param da rota (TanStack Router), não em estado local.

### Área de conteúdo
- Fundo `background` (#F2F3FF), padding de 24px, cartão branco `rounded-card shadow-card` com o conteúdo.

### Rodapé (`AppFooter`)
- Centralizado: marca CITEC + "© 2026 IARA. Todos os direitos reservados." em auxiliar.

## AuthLayout (Login)

Tela inteira dividida ao meio:
- **Esquerda**: fundo `auth-illustration-bg`, ilustração de uma pessoa abrindo um cadeado (exportar do Figma como SVG para `src/assets/`).
- **Direita**: fundo branco, formulário centralizado vertical e horizontalmente, largura máxima ~360px.

===== FIM: iara-ui/references/layout.md =====

===== INÍCIO: iara-ui/references/components.md =====
# Componentes do painel IARA

Base: primitivos shadcn em `src/components/ui`, restilizados com os tokens. Componentes de domínio do painel em `src/components/admin`. Toda variante fica no componente (com `cva`, como o shadcn já faz), nunca em classes soltas na tela.

## Button

| Variante | Visual | Uso |
|---|---|---|
| `primary` | `bg-primary text-primary-foreground rounded-pill` | Entrar, Salvar, Salvar Mudanças, Enviar |
| `outline` | contorno `primary`, texto `primary`, fundo branco | Cadastrar professor, Filtro, ações secundárias |
| `outline-danger` | contorno `danger`, texto `danger` | Cancelar em formulários, Sair em telas de conta |
| `danger` | `bg-danger text-danger-foreground` | Deletar, Desativar, Bloquear (dentro do modal de confirmação) |
| `ghost-danger` | só texto `danger` | Cancelar dentro do modal de confirmação |
| `icon` | só ícone, sem fundo, `aria-label` obrigatório | ações de linha da tabela |

Pares de ação de formulário: alinhados à direita, `Cancelar` (`outline-danger`) antes da ação principal (`primary`).

## Input, Select, Textarea

- Rótulo acima (`Label`, 12px/500), campo com `bg-background` (lavanda), sem borda forte, `rounded-field`, altura ~40px.
- Ícone opcional à esquerda (e-mail, cadeado) e botão de olho à direita no campo de senha (`aria-label="Mostrar senha"`/`"Ocultar senha"`).
- Erro: borda `danger` + mensagem 12px `text-danger` abaixo, ligada por `aria-describedby`. Erros do backend seguem a skill `backend-form-errors`.
- Select com chevron à direita (Select do shadcn).

## Formulário

- Agrupado em seções com título (`Informações de perfil`, `Endereço`...), grid de 2 a 4 colunas com gap de 16px.
- react-hook-form + zod; schema derivado dos tipos da API.

## RadioGroup em linha

- Opções lado a lado (ex.: Categoria no Bem-estar), marcador `primary` quando selecionado.

## FileUpload

- Área tracejada `rounded-field` com fundo `background`, ícone de upload em `primary` no centro, texto "Envie o documento arrastando para esta área ou selecionando no seu dispositivo." e auxiliar "Máximo de 500 MB por arquivo" (confirmar o limite real com a API).
- Aceita clicar e arrastar; teclado: Enter/Espaço abre o seletor.
- Lista de anexos abaixo: ícone do tipo (PDF/imagem), nome, tamanho, data de envio e botão `icon` de lixeira em `danger`.
- Progresso de envio por arquivo; erro por arquivo, sem travar os outros.

## DataTable (TanStack Table)

- Cabeçalho `bg-primary-dark text-primary-foreground`, cantos superiores arredondados.
- Checkbox de seleção em massa na primeira coluna (só se houver ação em massa na API).
- Colunas ordenáveis com ícone de ordenação; ordenação, paginação e busca vão como parâmetros para a API, nunca filtradas no cliente.
- Linhas brancas com divisória `border`, texto corpo.
- Última coluna "Ações": botões `icon` (visualizar, editar, excluir/desativar em `danger`).
- Acima da tabela, à direita: botão `outline` "Filtro" com chevron.
- Estados: skeleton de linhas ao carregar; estado vazio com mensagem e ação de cadastro; erro com "Tentar novamente".

## StatusChip

- Pílula pequena, 12px/500. Ativo: `bg-primary-soft text-primary-dark`. Inativo: `bg-background text-muted-foreground`.

## Modal (Dialog do shadcn)

- Cartão branco `rounded-card`, título à esquerda, botão "×" à direita (`aria-label="Fechar"`), fundo `overlay` com desfoque.
- Foco preso, Esc fecha, foco volta para quem abriu.

## ConfirmDangerDialog

Para excluir, desativar ou bloquear. Um único componente para o painel todo.

- Ícone de escudo com "!" em `danger`, centralizado.
- Título com a ação ("Desativar professor"), texto explicando a consequência.
- No design, há um campo de senha do administrador ("Somente administradores podem executar essa função. Por favor, digite sua senha para confirmar essa ação"). **Só inclua o campo se o endpoint aceitar a senha**; sem isso, o modal fica sem o campo e a pendência é registrada.
- Botões: `Cancelar` (`ghost-danger`) e a ação (`danger`), com estado de carregando no botão da ação.

## SuccessDialog

- Ícone em `primary` (ex.: avião de papel para "enviado"), mensagem centralizada, fecha com "×" ou Esc.

## StatCard (Dashboard)

- Cartão `bg-background rounded-card`, título no topo à esquerda, ícone em círculo à direita, valor numérico grande em `primary-dark`, descrição auxiliar abaixo.
- Estados: skeleton ao carregar, "—" com mensagem quando der erro.

## ProfileCard (Professores)

- Cartão `bg-primary-dark text-primary-foreground rounded-card`: foto (ou iniciais), nome, ID e status à esquerda; dados de conta (papel, criação, último acesso) ao centro; ações à direita (Editar em branco, Desativar em `danger`). Mostre só os campos que a API retorna.

===== FIM: iara-ui/references/components.md =====

===== INÍCIO: iara-ui/references/screens.md =====
# As 4 telas do painel IARA

Para cada tela: frame de referência, estrutura, estados e o que **não** copiar do protótipo. Campos e ações sempre conferidos em `src/api/types.gen.ts`.

## 1. Login (`/login`), Fase 1

Referência: PDF 2.3, frame "Login".

- `AuthLayout`. Formulário: logo IARA, título "Entrar", subtítulo "Acesse o painel de gestão do IARA".
- Campos: E-mail (ícone de envelope) e Senha (ícone de cadeado + olho).
- Linha abaixo dos campos: link "Esqueci minha senha" à esquerda, checkbox "Lembrar de mim" à direita.
- Botão `primary` largura total "Entrar".
- Texto final: "Não tem conta? Entre em contato com o desenvolvedor".
- Estados: botão com carregando; erro de credencial acima do botão (mensagem do backend); sessão expirada mostra aviso ao voltar para o login.
- Modais do design "Criar conta" (solicita acesso ao administrador, depois "Sua solicitação foi enviada ao administrador.") e "Esqueci a senha" (e-mail + Cancelar/Enviar): **só implemente se houver endpoint**. Sem endpoint, "Esqueci minha senha" fica fora ou desabilitado, e isso é pendência.

## 2. Dashboard (`/`), Fase 2

Referência: PDF 2.4 (só o estilo dos cards; o conteúdo do protótipo é Lorem ipsum).

- `AdminLayout`, `PageHeader` com título "Dashboard" e descrição curta. Sem pesquisa nem botão de cadastro.
- Uma linha com **três `StatCard`**, um para cada número de `/reports/summary/`. Títulos e ícones conforme o significado de cada campo da resposta.
- Os blocos médios/grandes do protótipo não entram até existir dado para eles.

## 3. Professores (`/teachers`), Fase 3

Referência visual: PDF 2.5 "Gerenciador de usuários" (lista, perfil, edição, modais).

**Lista**
- `PageHeader`: "Professores", descrição, pesquisa ("Pesquisar professor") e botão `outline` "Cadastrar professor".
- Cartão com título "Lista de professores", botão "Filtro" e `DataTable` paginada pela API. Colunas conforme a API (o protótipo tem Nome, Email, Status, Nível); status com `StatusChip`. Ações: editar e desativar.

**Detalhe / edição**
- `ProfileCard` no topo, depois formulário em seções. Só os campos da API; o bloco "Endereço" e CPF/CRM/CNPJ do protótipo não entram se a API não tiver.
- Vincular a instituição: Select com as instituições da API dentro do formulário.
- Rodapé do formulário: "Cancelar" + "Salvar alterações".
- Desativar: `ConfirmDangerDialog` "Desativar professor".

## 4. Bem-estar (`/wellbeing`), Fase 4

Referência visual: PDF 2.6 "Gerenciador de conteúdo".

**Lista**
- `PageHeader`: "Bem-estar", descrição, pesquisa ("Pesquisar conteúdo") e botão "Cadastrar módulo".
- `DataTable` com colunas da API (o protótipo tem Título, Categoria, Visibilidade). Ações: visualizar, editar, excluir.

**Cadastro / edição**
- Campos do protótipo, se existirem na API: Título, Descrição (textarea), Categoria (`RadioGroup` em linha), Visibilidade (Select: Público, Privado, Restrito).
- `FileUpload` para a mídia, com a lista de anexos já enviados na edição.
- Rodapé: "Cancelar" + "Salvar".
- Excluir: `ConfirmDangerDialog` "Excluir módulo".

## Fora de escopo

Relatórios, Cadastros, Notificações, Configurações, Logs e Suporte, Minha Conta e o app mobile inteiro (PDF páginas 1 a 11).

## Erros do protótipo a não copiar

- "Remember me" → "Lembrar de mim"
- "solitação foi o enviada" → "solicitação foi enviada"
- "Títiulo" → "Título"; "Complemto" → "Complemento"
- Busca da tela de conteúdo escrita "Pesquisar usuário" → "Pesquisar conteúdo"
- Textos Lorem ipsum nas descrições de seção e cards → texto real ou TODO no arquivo de textos
- Itens do menu com "SVG" no lugar do ícone → ícone real

## Pendências de design (registrar, não decidir sozinho)

- Valores marcados ⚠️ em `tokens.md`
- Tema escuro (não desenhado) e larguras além de 1440
- Contraste do texto branco sobre `#0D9488`
- Senha do administrador na confirmação de exclusão/desativação
- Modais de "Criar conta" e "Esqueci a senha"

===== FIM: iara-ui/references/screens.md =====
