# Tokens do painel IARA

**Transcrição provisória.** Enquanto `apps/frontend/src/styles.css` tiver os tokens do *template* (`--sea-ink`, `--lagoon`…), esta tabela é a referência. Depois que os tokens forem transcritos para `styles.css`, **ele** passa a ser a fonte e esta tabela só registra papel e status.

Status: ✅ = hexadecimal escrito no PDF de design · ⚠️ = lido de imagem, a confirmar no Figma.

Nome, estrutura e uso de token seguem a skill `design-tokens` — aqui ficam só os valores.

## Cores

| Token | Valor | Status | Papel |
|---|---|---|---|
| `primary` | `#0D9488` | ✅ | botão principal, item ativo do menu, links, ícone de pesquisa e de upload |
| `primary-foreground` | `#FFFFFF` | ⚠️ | texto sobre `primary` |
| `primary-strong` | `#134E4A` | ✅ | cabeçalho de tabela, cartão de perfil |
| `primary-strong-foreground` | `#FFFFFF` | ⚠️ | texto sobre `primary-strong` |
| `background` | `#F2F3FF` | ✅ | fundo da área de conteúdo, faixa do rodapé, cartões do Dashboard, preenchimento de campo lavanda |
| `foreground` | quase preto | ⚠️ | títulos e texto padrão (valor não estimado — pegar no Figma) |
| `card` / `popover` | `#FFFFFF` | ⚠️ | cartão de conteúdo, menu lateral, barra superior, modal |
| `card-foreground` / `popover-foreground` | igual a `foreground` | ⚠️ | texto sobre `card` |
| `muted-foreground` | `#6B7280` | ⚠️ | placeholder, texto auxiliar, data de envio |
| `border` | `#E5E7EB` | ⚠️ | divisória de linha de tabela, linha do menu e da barra superior |
| `input` | cinza médio | ⚠️ | borda do campo branco (valor não estimado — pegar no Figma) |
| `ring` | igual a `primary` | — | foco (padrão do projeto; o Figma não desenhou foco) |
| `destructive` | `#DC2626` | ⚠️ | "Sair", lixeira, escudo do modal, "Cancelar", botão de confirmação destrutiva |
| `destructive-foreground` | `#FFFFFF` | ⚠️ | texto sobre `destructive` |
| `auth-illustration` | `#C9E9EA` | ⚠️ | metade esquerda do Login |
| `overlay` | cinza-escuro translúcido | ⚠️ | fundo de modal; opacidade e desfoque ficam no componente `Dialog`, não no token |

Notas:

- O PDF escreve `#134E4A` e `#0D9488` na seção do **app** (1.2, "Identidade visual"); o uso no gerenciador foi conferido só pela imagem.
- O PDF cita "laranja/vermelho" para ação destrutiva sem dar o hexadecimal; nos frames do gerenciador o vermelho parece mais puro que `#DC2626`.
- O azul-marinho e as cores da estrela do logotipo **não são tokens**: existem só dentro do SVG do logo.
- O verde-claro de "cards e destaques" do PDF é do app; nenhum frame do gerenciador o usa.

## Tipografia

Família: **Inter** ⚠️ (não está escrita no PDF; reconhecida pela imagem). Hoje `styles.css` carrega Manrope e Fraunces, do *template*.

Tamanhos ⚠️ estimados pela proporção dos frames de 1440 px; usar o utilitário da escala do Tailwind mais próximo, nunca valor arbitrário.

| Papel | Tamanho / peso ⚠️ | Cor | Exemplo no frame |
|---|---|---|---|
| Título de página (`h1`) | ~24px / 600 | `foreground` | "Gerenciador de usuários" |
| Título de cartão ou seção | ~24px / 400 | `foreground` | "Lista de contas cadastradas", "Informações de perfil" |
| Rótulo de campo | ~16px / 500 | `foreground` | "Nome Completo" |
| Corpo, linha de tabela, item de menu | ~14–16px / 400 | `foreground` | linhas da tabela |
| Cabeçalho de tabela | ~16px / 500 | `primary-strong-foreground` | "Nome", "Email" |
| Descrição e auxiliar | ~14px / 400 | `foreground` ou `muted-foreground` | descrição da página, "Enviado dia…" |
| Botão | ~16px / 600 | conforme a variante | "Salvar" |

## Forma e sombra

| Token | Valor ⚠️ | Uso |
|---|---|---|
| raio de pílula | `9999px` | botões; item ativo do menu (só o lado esquerdo) |
| raio de cartão | ~24px | cartão de conteúdo, cartões do Dashboard, modal, cantos de baixo do cabeçalho de página |
| raio de campo | ~8–12px | campos, selects, área de upload, cartão de perfil |
| sombra de campo lavanda | sombra curta para baixo | campos lavanda e cartões do Dashboard |
| largura do menu lateral | ~200px | `Sidebar` |

Tela de referência: **1440 × 1024**. Não há frame de outra largura nem de tema escuro.

## Destino em `src/styles.css`

Exemplo do formato final (três camadas, skill `design-tokens`). Não é substituto literal do arquivo: `@plugin` e o carregamento da fonte continuam existindo, e o bloco `data-theme="dark"` só volta se o tema escuro for desenhado.

```css
:root {
	--primary: #0d9488;
	--primary-foreground: #ffffff; /* a confirmar no Figma */
	--primary-strong: #134e4a;
	--primary-strong-foreground: #ffffff; /* a confirmar no Figma */
	--background: #f2f3ff;
	--destructive: #dc2626; /* a confirmar no Figma */
	--ring: var(--primary);
	/* demais tokens da tabela: só com o valor confirmado no Figma */
}

@theme inline {
	--color-primary: var(--primary);
	--color-primary-foreground: var(--primary-foreground);
	--color-primary-strong: var(--primary-strong);
	--color-primary-strong-foreground: var(--primary-strong-foreground);
	--color-background: var(--background);
	--color-destructive: var(--destructive);
	--color-ring: var(--ring);
}
```

## Contraste — divergências a sinalizar

Mínimos em `ui-accessibility` passo 7 (4,5:1 para texto; 3:1 para texto grande, ícone e borda). Pares do design abaixo do mínimo para texto de tamanho normal:

| Par | Onde aparece | Contraste |
|---|---|---|
| branco sobre `#0D9488` | botão principal, item ativo do menu, select preenchido | ~3,7:1 |
| `#0D9488` sobre branco | texto do botão `outline`, links | ~3,7:1 |
| `#0D9488` sobre `#F2F3FF` | texto ou ícone `primary` em área lavanda | ~3,4:1 |
| `muted-foreground` ⚠️ sobre `#F2F3FF` | placeholder em campo lavanda | ~4,4:1 |

Branco sobre `#134E4A` passa com folga (~9,5:1).

Decisão **pendente com o design** (ex.: escurecer `primary` para algo como `#0F766E`, ~5,5:1, ou aceitar a exceção). Até lá: seguir o Figma e listar a pendência no relatório — não trocar a cor por conta própria.
