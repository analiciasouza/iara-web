# Design de UI — `apps/frontend`

Regras de interface que o subagente `frontend` segue ao transformar o design do Figma em tela. Complementa [`frontend-engineering-guidelines.md`](frontend-engineering-guidelines.md) (código, estado, testes) e `architecture/architecture-web.md` §9.1 e §11 (stack de componentes e telas). Aqui está só o que é visual: de onde vem o design, como ele vira token, quais estados toda tela tem e o piso de acessibilidade.

## 1. Fonte da verdade

1. **O Figma decide a aparência.** Cor, tipografia, espaçamento, raio, sombra, layout e texto das telas vêm do arquivo do Figma — nunca do gosto de quem implementa nem de um padrão de biblioteca.
2. **Este documento decide o processo**, não a aparência: nenhum valor de cor ou medida é registrado aqui. O valor vive no Figma e é transcrito uma única vez em `apps/frontend/src/styles.css` (§2).
3. **Sem acesso ao frame, não se implementa a tela.** Implementar "parecido" de memória ou inventar layout é retrabalho garantido — parar e pedir o frame (link ou exportação).
4. **Divergência é sinalizada, não resolvida em silêncio.** Se o Figma pede algo que quebra uma regra deste documento (contraste abaixo do mínimo, estado que não foi desenhado, tela fora do escopo travado), avisar a usuária com as opções — nem seguir o Figma calado, nem "corrigir" o design por conta própria.
5. **O que o Figma não desenhou não é inventado.** Estado vazio, erro, carregamento ou breakpoint sem frame: usar o padrão da §4/§6 e avisar que foi usado o padrão.

## 2. Tokens

Três camadas, sempre nesta ordem — pular uma é o que faz a tela sair diferente do Figma na próxima mudança de cor:

| Camada | Onde vive | Exemplo |
|---|---|---|
| Variável do Figma | Arquivo do Figma (*variables*/*styles*) | `color/primary` |
| Variável CSS semântica | `src/styles.css`, em `:root` e no bloco do tema escuro | `--primary` |
| Utilitário Tailwind | Gerado por `@theme inline` em `src/styles.css` | `bg-primary` |

Regras:

- **Nome semântico, não descritivo.** O token diz o papel (`primary`, `muted-foreground`, `destructive`), nunca a cor (`green-500`, `lagoon`). É o que permite trocar o valor sem tocar em componente.
- **Nomes no padrão shadcn** (`background`, `foreground`, `card`, `popover`, `primary`, `secondary`, `muted`, `accent`, `destructive`, `border`, `input`, `ring`, cada cor de fundo com o par `-foreground`). Os primitivos copiados do shadcn já esperam esses nomes; outro vocabulário obriga a reescrever cada componente copiado. Token do Figma sem equivalente nessa lista ganha nome semântico novo, registrado em `styles.css`.
- **Componente e rota só usam utilitário de token.** Proibido em `src/components/` e `src/routes/`: hexadecimal ou `rgb()` literal, valor arbitrário (`bg-[#173a40]`, `p-[13px]`, `text-[15px]`) e `bg-[var(--x)]`. Se o valor do Figma não cabe na escala, o token é que está faltando — adicionar em `styles.css`.
- **Tema troca pelo token, não pela classe.** O valor de cada variável muda sob `:root[data-theme="dark"]`; componente nunca usa a variante `dark:`. Tema que o Figma não desenhou não é implementado (§7).
- **Espaçamento, tamanho de fonte e raio** usam a escala do Tailwind. Se a escala do Figma for outra, ela é declarada em `@theme` uma vez — não corrigida com valor arbitrário em cada tela.
- **Fonte** é declarada em `@theme` (`--font-sans`) e carregada num único lugar.

## 3. Componentes

- **Primitivo interativo vem do shadcn/Radix**, copiado para `src/components/ui/` (`architecture-web.md` §9.1). Modal, menu, dropdown, combobox, tooltip, toast e select nunca são escritos do zero.
- **A aparência do primitivo é ajustada para o Figma no próprio arquivo copiado**, uma vez — não sobrescrita com `className` em cada uso.
- **Variação visual é uma `variant` do componente** (`variant="destructive"`, `size="sm"`), nunca um conjunto de classes repetido em duas telas. Segunda ocorrência do mesmo bloco visual vira componente em `src/components/`.
- **Componente do Figma mapeia para um componente do código com o mesmo nome** (em inglês), para que design e código sejam rastreáveis entre si.
- **Ícone** vem de uma única biblioteca; ícone decorativo leva `aria-hidden`.
- **Dependência nova** (o shadcn traz `class-variance-authority`, `clsx`, `tailwind-merge`, pacotes `@radix-ui/*` e uma biblioteca de ícones) é registrada em `architecture-web.md` §9 ao ser instalada.

## 4. Estados de tela

Toda tela ou bloco que depende de dado do servidor trata os quatro estados — o Figma costuma desenhar só o "com dados":

| Estado | Quando | Padrão quando o Figma não desenhou |
|---|---|---|
| Carregando | `isPending` da query | *Skeleton* com a forma do conteúdo final; nunca tela em branco nem layout que "pula" |
| Vazio | Sucesso com zero itens | Mensagem dizendo o que não existe e a ação para criar, se houver |
| Erro | `isError` da query | Mensagem em pt-BR vinda do erro tipado de `client.ts` e botão "Tentar novamente" (`refetch`) |
| Com dados | Sucesso | O frame do Figma |

Mutação (salvar, excluir, enviar):

- Botão de envio fica desabilitado e indica progresso enquanto `isPending` — evita envio duplo.
- Sucesso é confirmado de forma visível (toast ou fechamento do modal com a lista atualizada).
- Erro de validação vai para o campo (skill `backend-form-errors`); erro que não é de campo vai para um alerta no formulário.
- Ação destrutiva pede confirmação em diálogo, com o nome do item no texto.

## 5. Acessibilidade

Piso: **WCAG 2.1 nível AA**. Não é opcional nem "depois" — o painel é avaliado em banca e primitivo Radix já entrega a maior parte se não for quebrado.

- **Contraste** mínimo de 4,5:1 para texto e 3:1 para texto grande, ícone e borda de controle. Par de token do Figma abaixo disso é divergência (§1, regra 4).
- **Foco visível** em todo elemento interativo, usando o token `ring`. Nunca `outline-none` sem substituto.
- **Tudo opera por teclado**, na ordem visual. Modal prende o foco e o devolve ao fechar (o Radix faz — não reimplementar).
- **HTML semântico primeiro:** `button` para ação, `a`/`Link` para navegação, um `h1` por tela, hierarquia de títulos sem pular nível, `table` com `th` e `scope` para dado tabular.
- **Todo campo tem `label` associado**; erro do campo é ligado por `aria-describedby` e o campo recebe `aria-invalid`.
- **Botão só com ícone tem `aria-label`** em pt-BR.
- **Informação nunca depende só de cor** (status também tem texto ou ícone).
- **Mudança assíncrona é anunciada:** toast e erro de formulário em região `aria-live`.
- **Animação respeita `prefers-reduced-motion`.**

## 6. Layout e responsividade

- Estrutura de página (cabeçalho, navegação, largura máxima do conteúdo) é definida uma vez no layout raiz e reaproveitada pelas quatro telas — tela não redefine margem de página.
- Breakpoints implementados são os que o Figma desenhou. Sem frame para uma largura, o piso é: nenhuma rolagem horizontal da página e tabela com rolagem própria.

## 7. Pendências

| Pendência | Efeito |
|---|---|
| O design chegou como PDF (`docs/design/iara-design.pdf`, cópia local fora do versionamento, frames de 1440 × 1024), lido na skill `iara-ui`; o arquivo do Figma só foi consultado na Fase 4, para a tela de Bem-estar | Cor e medida lidas de imagem nas demais telas ficam "a confirmar no Figma" — a lista está em `.claude/skills/iara-ui/references/tokens.md` |
| `muted` não tem valor exato no design; `src/styles.css` usa valor provisório (`foreground` e `input` foram confirmados no Figma na Fase 4) | Confirmar no Figma e corrigir o token |
| O Figma não desenhou tema escuro | O painel só tem tema claro; o `ThemeToggle` e o bloco `data-theme="dark"` foram removidos na Fase 2 |
| SVG do logo CESMAC/CITEC não está no repositório; o logotipo IARA está no Login (SVG) e no `Sidebar` (PNG 1x/2x/3x) | `AppFooter` usa o nome em texto até o asset chegar; a `Topbar` segue com "IARA" em texto, como no protótipo |
| As telas "Modelo de IA" (Fase IA-4), "Instituições" e "Relatórios", próprias desde 25/10/2026, não têm frame no Figma | Padrão do projeto, montado com os tokens e primitivos existentes; proposta aprovada pela usuária sem frame. Se o Figma ganhar o frame, ele vence (§1) |
| Os campos "Título do link" e "Link (URL)" e o "Link salvo" do formulário de conteúdo de Bem-estar não têm frame no Figma | Padrão do projeto, com o campo lavanda e os primitivos existentes. Se o Figma ganhar o frame, ele vence (§1) |
| O Figma só desenhou a largura de 1440 px | Vale o piso da §6 para as demais larguras |
| Contraste de `#0D9488`, `#8B8B8B` e da borda `#D3D3D3` abaixo do WCAG AA (§5) | Decidido na Fase 5: `primary`, `muted-foreground` e `input` escurecidos (tabela em `.claude/skills/iara-ui/references/tokens.md`) |
| Campos do Login e do formulário de conteúdo foram desenhados sem rótulo visível (§5) | Decidido na Fase 4: campo lavanda com rótulo visível acima, em todas as telas |
| shadcn sem `components.json`: os primitivos são copiados à mão e a biblioteca de ícones é `lucide-react` | Criar o `components.json` na primeira fase que usar o CLI do shadcn |
