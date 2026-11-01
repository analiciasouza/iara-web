# Layout do painel IARA

Dois layouts:

- **`AuthLayout`** — só o Login.
- **`AdminLayout`** — Dashboard, Professores e Bem-estar.

Medidas ⚠️ são lidas de imagem (ver `tokens.md`).

## Onde vive no código

O `AdminLayout` é implementado uma vez, na rota de layout `src/routes/_admin.tsx`, com `<Outlet />` (`architecture-web.md` §10). As três telas internas ficam em `src/routes/_admin/`.

- A mesma rota de layout carrega a guarda de sessão: sem sessão ou com `role` diferente de `ADMIN` → `/login` (`TODO-frontend.md`, Frontend Fase 1).
- `__root.tsx` fica só com providers e o shell HTML; o `Header` e o `Footer` do *template* saem.

## AdminLayout (frame de 1440 × 1024)

```
┌────────────┬─────────────────────────────────────────────────────────┐
│ ✦ IARA     │                                           Nome do admin │ ← Topbar
│ Gerenciador├─────────────────────────────────────────────────────────┤
│ WEB        │ Título da página                                        │ ← PageHeader
│────────────│ descrição curta                      [ Cadastrar … ]    │   (mesmo bloco branco)
│ ▣ Dashboard╰─────────────────────────────────────────────────────────╯
│ ▣ Professor│ ╭─────────────────────────────────────────────────────╮ │
│ ▣ Bem-estar│ │                                                     │ │
│            │ │        conteúdo da página (cartão branco)           │ │ ← fundo lavanda
│            │ │                                                     │ │
│            │ ╰─────────────────────────────────────────────────────╯ │
│ ↦ Sair     │ ╭──── logo CESMAC/CITEC  © 2026 IARA. Todos os … ─────╮ │ ← AppFooter
└────────────┴─────────────────────────────────────────────────────────┘
```

### `Sidebar`

- Fundo `card`, largura fixa ~200px ⚠️, altura da tela.
- Topo: logotipo IARA (estrela colorida + nome) em 112 × 34px (o PNG de 138 × 42 reduzido a pedido da usuária, 01/11/2026) e, abaixo, "Gerenciador WEB" em texto pequeno; uma linha `border` separa o topo dos itens.
- Itens, nesta ordem, cada um com ícone de traço fino + rótulo:

  | Rótulo | Rota | No protótipo |
  |---|---|---|
  | Dashboard | `/` | Dashboard |
  | Relatórios | `/reports` | Relatórios (o item existe no protótipo, sem frame próprio) |
  | Professores | `/teachers` | Usuários |
  | Instituições | `/institutions` | — (não desenhado; decisão da usuária em 25/10/2026) |
  | Bem-estar | `/wellbeing` | Conteúdo |

- Os outros itens do protótipo (Cadastros, Notificações, Logs e Suporte) **não entram** — escopo travado.
- Item ativo: fundo `primary`, texto e ícone `primary-foreground`, arredondado **só à esquerda** e encostado na borda direita do menu. Vem de `activeProps` do `<Link>`, nunca de estado manual.
- Base do menu: "Configurações" (`/settings`, ícone `Settings`, em `nav` próprio; não desenhado, decisão da usuária em 01/11/2026), depois "Sair" com ícone, texto em `destructive`. Chama `POST /auth/logout/` pela camada de auth.
- Ícones: o protótipo tem "SVG" no lugar de vários. Biblioteca de ícones ainda não escolhida (pendência).

### `Topbar`

- Faixa branca com o nome do usuário logado à direita e uma linha `border` embaixo. O protótipo tem "IARA" em texto à esquerda; **saiu por decisão da usuária (01/11/2026)**, porque repetia a logo do menu lateral, logo ao lado.
- O protótipo tem três ícones à direita (perfil, tema, notificações). **Nenhum entra:** perfil e notificações não têm tela nem endpoint; tema escuro não foi desenhado (`frontend-design-guidelines.md` §7). Fica registrado como pendência.

### `PageHeader`

- Continua o bloco branco da `Topbar`, com os **cantos de baixo arredondados** (raio de cartão). Não é um cartão separado.
- Esquerda: título (`h1`, título de página) e descrição curta em duas linhas no máximo.
- Direita: botão de cadastro `outline` com ícone, quando a tela tiver.
- O protótipo tem um campo "Pesquisar…" no centro. **Não entra:** `GET /teachers/` e `GET /wellbeing/modules/` só aceitam `page` e `page_size`, e filtrar no cliente é proibido. Pendência de backend.
- Props sugeridas: `title`, `description`, `action?`.

### Área de conteúdo

- Fundo `background`, com espaço ⚠️ de ~32px entre o `PageHeader` e o cartão no frame; 24px no painel, como o padding interno do cartão (decisão da usuária em 01/11/2026).
- Um cartão branco (`card`, raio de cartão) com o conteúdo da tela. A tela não redefine margem de página.

### `AppFooter`

- Faixa `background` com cantos de cima arredondados, centralizada: logo CESMAC/CITEC + "© 2026 IARA. Todos os direitos reservados."
- O ano vem do código, não fixo. O SVG do logo CESMAC/CITEC ainda não existe em `apps/frontend` (pendência de asset).

## AuthLayout (Login)

Tela inteira em duas colunas:

- **Esquerda (o que sobra da largura):** fundo `auth-illustration`, ilustração de uma pessoa abrindo um cadeado com uma chave (`src/assets/login-illustration.png`, exportada do Figma como PNG, até 582px de largura). É decorativa (`alt=""`).
- **Direita (600px, confirmado no Figma):** fundo branco, formulário centralizado na vertical e na horizontal, com 336px de largura. Implementado em `src/components/AuthLayout.tsx`, que é dono do `<main>` e do logotipo.
- **Largura menor que `lg`** (não desenhada): a ilustração some e fica só a coluna do formulário, em largura total.

## Largura menor que 1440

Não foi desenhada. Piso de `frontend-design-guidelines.md` §6: nenhuma rolagem horizontal da página; tabela com rolagem própria. Comportamento do menu em tela estreita é pendência — não inventar menu recolhível.
