# Tokens do painel IARA

**Fonte dos valores: `apps/frontend/src/styles.css`.** Esta tabela registra papel e status de cada token; se divergir do arquivo, o arquivo vence.

Status: ✅ = hexadecimal escrito no PDF de design ou confirmado em variável do Figma (nome da variável entre parênteses) · ⚠️ = lido de imagem, a confirmar no Figma · ajustado = valor do Figma trocado para passar no contraste WCAG AA (ver "Contraste").

Nome, estrutura e uso de token seguem a skill `design-tokens` — aqui ficam só os valores.

## Cores

| Token | Valor | Status | Papel |
|---|---|---|---|
| `primary` | `#0F766E` | ajustado (Figma: `#0D9488`, primaria) | botão principal, item ativo do menu, links, borda e ícone do upload, select preenchido da edição |
| `primary-foreground` | `#FFFFFF` | ⚠️ | texto sobre `primary` — ver "Texto claro" nas notas |
| `primary-strong` | `#134E4A` | ✅ | cabeçalho de tabela, cartão de perfil |
| `primary-strong-foreground` | `#FFFFFF` | ⚠️ | texto sobre `primary-strong` |
| `background` | `#F2F3FF` | ✅ (surface) | fundo da área de conteúdo, faixa do rodapé, cartões do Dashboard, preenchimento do campo lavanda, texto do select `filled-primary` |
| `foreground` | `#1E1E1E` | ✅ (Texto escuro) | títulos e texto padrão |
| `card` / `popover` | `#FFFFFF` | ⚠️ | cartão de conteúdo, menu lateral, barra superior, modal |
| `card-foreground` / `popover-foreground` | igual a `foreground` | — | texto sobre `card` |
| `secondary` | `#C7C7C7` | ✅ (cinza médio) | select preenchido sem destaque ("Visibilidade" no cadastro) |
| `secondary-foreground` | igual a `foreground` | — | texto sobre `secondary` |
| `muted` | `#E5E7EB` | ⚠️ | círculo do ícone do `StatCard`, skeleton (sem valor no design) |
| `muted-foreground` | `#6B6B6B` | ajustado (Figma: `#8B8B8B`, cinza escuro) | placeholder, texto auxiliar, data de envio |
| `label` | `#131B2E` | ✅ (Fundo Escuro) | rótulo de campo (`Label` variante `field`) |
| `border` | `#E5E7EB` | ⚠️ | divisória de linha de tabela, linha do menu e da barra superior |
| `input` | `#858585` | ajustado (Figma: `#D3D3D3`, cinza claro) | borda do campo |
| `ring` | igual a `primary` | — | foco (padrão do projeto; o Figma não desenhou foco) |
| `destructive` | `#E00808` | ✅ (Erro) | "Sair", lixeira, escudo do modal, "Cancelar", botão de confirmação destrutiva, mensagem de erro |
| `destructive-foreground` | `#FFFFFF` | ⚠️ | texto sobre `destructive` |
| `auth-illustration` | `#C5E8EB` | ✅ (frame "Login") | metade esquerda do Login |
| `overlay` | igual a `foreground` | ⚠️ | fundo de modal; opacidade e desfoque ficam no componente `Dialog`, não no token |

Notas:

- `foreground`, `destructive`, `input` e `muted-foreground` trocaram o valor provisório pelo do Figma na Fase 4; a troca vale para o painel inteiro.
- **"Texto claro" `#FBFBFB`** existe no Figma e não foi aplicado: `primary-foreground` segue `#FFFFFF`. Pendente.
- O PDF escreve `#134E4A` e `#0D9488` na seção do **app** (1.2, "Identidade visual"); o uso de `#134E4A` no gerenciador foi conferido só pela imagem.
- O azul-marinho e as cores da estrela do logotipo **não são tokens**: existem só dentro do SVG do logo.
- O verde-claro de "cards e destaques" do PDF é do app; nenhum frame do gerenciador o usa.

## Tipografia

Família: **Inter** ⚠️ (não está escrita no PDF; reconhecida pela imagem).

Tamanhos ⚠️ estimados pela proporção dos frames de 1440 px, salvo os marcados ✅; usar o utilitário da escala do Tailwind mais próximo, nunca valor arbitrário.

**Decisão da usuária (01/11/2026): o painel é um nível menor que o frame**, que ela achou grande demais. A coluna "Frame" guarda o valor do Figma; o Login segue o frame.

| Papel | Frame → painel | Cor | Exemplo no frame |
|---|---|---|---|
| Título do Login (`h1`) | 28px / 600 ✅ — token `text-auth-title` | `foreground` | "Entrar" |
| Título de página (`h1`) | ~24px → 20px (`text-xl`) / 600 | `foreground` | "Gerenciador de usuários" |
| Título de cartão, seção ou diálogo | ~24px → 18px (`text-lg`) / 400 | `foreground` | "Lista de conteúdo", "Cadastro de conteúdo" |
| Rótulo de campo | 18px ✅ → 14px (`text-sm`) / 500 | `label` | "Título", "Visibilidade" |
| Texto do campo | 17px ✅ (`text-field`, só no Login) → 14px (`text-sm`) | `foreground` | valor digitado no campo lavanda |
| Corpo, linha de tabela, item de menu, botão | ~14–16px → 14px (`text-sm`) / 400 (botão 600) | `foreground` | linhas da tabela |
| Cabeçalho de tabela | ~16px → 14px (`text-sm`) / 500 | `primary-strong-foreground` | "Nome", "Email" |
| Descrição e auxiliar | ~14px / 400 | `foreground` ou `muted-foreground` | descrição da página, "Enviado dia…" |
| Botão | ~16px / 600 | conforme a variante | "Salvar" |

## Forma e sombra

| Token | Valor | Uso |
|---|---|---|
| raio de pílula | `9999px` ⚠️ | botões, select preenchido; item ativo do menu (só o lado esquerdo) |
| raio de cartão | ~24px ⚠️ | cartão de conteúdo, cartões do Dashboard, modal, cantos de baixo do cabeçalho de página |
| raio de campo | 16px | campos, selects, área de upload (confirmado no Figma); cartão de perfil ⚠️ |
| `shadow-field` | `0 4px 2px rgba(0,0,0,0.25)` ✅ | campo lavanda (`input`, `textarea`, select `field`) |
| `shadow-select-filled` | `0 4px 4px rgba(0,0,0,0.25)` ✅ | select preenchido em pílula |
| largura do menu lateral | ~200px ⚠️ | `Sidebar` |

Tela de referência: **1440 × 1024**. Não há frame de outra largura nem de tema escuro.

## Estrutura em `src/styles.css`

Três camadas (skill `design-tokens`): `:root` com os valores, `@theme` com as escalas fora do Tailwind (`--text-field`, `--text-auth-title`, `--shadow-field`, `--shadow-select-filled`) e `@theme inline` ligando cada cor ao utilitário.

Escala nova em `@theme` também entra no `extendTailwindMerge` de `src/lib/utils.ts` — sem isso o `cn()` trata `text-field` como cor e o descarta ao lado de `text-foreground`.

## Contraste — ajustes feitos

Mínimos em `ui-accessibility` passo 7 (4,5:1 para texto; 3:1 para texto grande, ícone e borda). Na Frontend Fase 5 a usuária autorizou trocar os valores do Figma que ficavam abaixo do mínimo:

| Token | Figma → painel | Par que falhava | Antes | Depois |
|---|---|---|---|---|
| `primary` | `#0D9488` → `#0F766E` (mesma família teal) | branco sobre `primary` (botão, menu ativo); `primary` sobre branco (botão `outline`, links) | 3,7:1 | 5,5:1 |
| `primary` | idem | `#F2F3FF` sobre `primary` (select `filled-primary`) | 3,4:1 | 5,0:1 |
| `muted-foreground` | `#8B8B8B` → `#6B6B6B` | texto auxiliar sobre branco; placeholder sobre `#F2F3FF` | 3,4:1 / 3,1:1 | 5,3:1 / 4,8:1 |
| `input` | `#D3D3D3` → `#858585` | borda do campo lavanda sobre `#F2F3FF` (mínimo 3:1) | 1,4:1 | 3,4:1 |

Passam com folga: branco sobre `#134E4A` (~9,5:1), `#1E1E1E` sobre `#F2F3FF` (~15:1) e sobre `#C7C7C7` (~9,9:1), `#131B2E` sobre branco (~17:1). `#E00808` sobre branco passa no limite (~5,0:1).

Cor nova vinda do Figma passa pela mesma conta antes de virar token.
