# Componentes do painel IARA

Aparência de cada componente no design. Primitivos interativos vêm do shadcn, em `src/components/ui/`; componentes do painel ficam em `src/components/` (regras em `figma-to-code` e `frontend-design-guidelines.md` §3).

Os primitivos seguem o padrão shadcn, copiados à mão para `src/components/ui/` — não há `components.json` nem CLI do shadcn. As variantes usam `class-variance-authority` e os ícones vêm de `lucide-react`. A aparência abaixo é aplicada no arquivo copiado, como `variant`.

Medidas ⚠️ são lidas de imagem (ver `tokens.md`).

## Button

Todos em pílula. Frame ⚠️ ~44px; no painel, 36px (`default`, `wide` com 144px de largura e `icon`), texto `text-sm` e ícone de 16px. `lg` (44px, `text-base`) e `icon-lg` (44px) só no Login, que segue o frame (decisão da usuária em 01/11/2026).

| `variant` | Visual | Uso no painel |
|---|---|---|
| `default` | `bg-primary text-primary-foreground` | Entrar, Cadastrar, Salvar, Salvar alterações |
| `outline` | borda e texto `primary`, fundo branco, ícone à esquerda | Cadastrar professor, Cadastrar conteúdo, Voltar para a lista |
| `outline-destructive` | borda e texto `destructive`, fundo branco | Cancelar em formulário |
| `destructive` | `bg-destructive text-destructive-foreground` | ação do modal de confirmação (Desativar, Excluir) |
| `ghost-destructive` | só texto `destructive` | Cancelar dentro do modal de confirmação |
| `ghost` + `size="icon"` | só ícone, sem fundo | ações de linha da tabela, fechar modal, mostrar senha |

Tamanhos além de `default` e `icon`: `wide` (largura fixa, par de ações do formulário no cartão) e `icon-lg` (ícone maior, lixeira da lista de anexos).

- Par de ações do formulário (`FormActions`): alinhado à direita, "Cancelar" (`outline-destructive`) antes da ação principal (`default`). `variant="dialog"` (padrão) no rodapé de diálogo; `variant="page"` no formulário dentro do cartão, com botões `wide` e mais espaço entre eles.
- Contraste do texto em `default` e `outline`: ver "Contraste" em `tokens.md`.

## Campos

**Estilo único: campo lavanda com rótulo visível acima.** Vale para o painel inteiro (Login, Professores, Bem-estar) e mora nos primitivos `input`, `textarea` e no gatilho do `select` — não se estiliza campo na tela. O estilo "contorno" (fundo branco) deixou de existir.

- Caixa: fundo `background`, borda `input`, sombra `shadow-field`, texto `text-sm`, altura 40px, raio `rounded-xl`; textarea com altura mínima de 96px, redimensionável só na vertical. **Decisão da usuária (01/11/2026):** o Figma tem campos de 48px com `text-field` (17px), achados grandes demais; o painel inteiro usa o tamanho menor. O Login mantém o do Figma com `density="comfortable"` no `Input` e no `Label` (ícone e botão "Mostrar senha" posicionados para 48px).
- Rótulo: `Label` acima do campo, em `text-sm` (14px). Variantes: `default` (medium), `field` (medium em `label`, formulário de conteúdo) e `option` (texto ao lado de um botão de opção). No Login, `density="comfortable"` volta a 16px.
- Botão dentro do campo ("Mostrar chave" de Modelo de IA): `size-9`, centrado na vertical sobre o campo de 40px.
- Campo com ícone (Login, como no Figma): o ícone decorativo fica sobre o campo, à esquerda, e o `Input` ganha `pl-11` (`px-11` quando há botão à direita, como "Mostrar senha"). É composição na tela, não variante do primitivo.
- **Decisão da usuária:** o Figma põe o nome dentro do campo, sem rótulo; o rótulo visível acima foi escolhido por acessibilidade (`ui-accessibility` passo 3). Não voltar ao texto de dica como único nome do campo.
- Select — variantes do gatilho:

  | `variant` | Visual | Uso |
  |---|---|---|
  | `field` (padrão) | mesma caixa lavanda do `input`, chevron à direita | selects de Professores |
  | `filled-secondary` | pílula `bg-secondary`, sombra `shadow-select-filled` | "Visibilidade" no cadastro de conteúdo |
  | `filled-primary` | pílula `bg-primary` com texto `background` | "Visibilidade" na edição de conteúdo |

- RadioGroup (`ui/radio-group.tsx`, sobre `@radix-ui/react-radio-group`): botões de opção em linha, quatro por linha no frame, quebrando com mais opções; cada opção tem um `Label` `option`. Uso: categoria do conteúdo. O nome do grupo é um `Label` `field` ligado por `aria-labelledby`.
- Switch (`ui/switch.tsx`, sobre `@radix-ui/react-switch`): liga/desliga com `Label` ao lado. Uso: "Resposta em JSON" no diálogo de modelo de IA. Sem frame no Figma — padrão do projeto.
- Campo de senha: ícone de cadeado à esquerda e botão de olho à direita.
- Estado de erro e de foco não foram desenhados: padrão de `ui-accessibility` e `backend-form-errors`.
- Contraste da borda e do placeholder: ver "Contraste" em `tokens.md`.

## Formulário

- Seções com título de seção ("Informações de perfil") e grade de colunas com espaço ⚠️ de ~16px.
- O protótipo tem muito mais campos do que a API; os campos reais de cada formulário estão em `screens.md`.

## DataTable

- Título de seção acima, à esquerda; na lista de conteúdo, o botão `outline` de cadastro fica à direita dele.
- Na lista de conteúdo, a célula repete o nome da coluna em negrito antes do valor ("Categoria: …", "Visibilidade: …") e o título vai em negrito, como no frame.
- Cabeçalho: faixa `bg-primary-strong text-primary-strong-foreground`, **reta e de ponta a ponta do cartão** (sem cantos arredondados), altura ⚠️ ~76px no frame; 48px no painel, com `px-6` (decisão da usuária em 01/11/2026).
- Linhas: fundo branco, divisória `border`, altura ⚠️ ~58px no frame; 44px no painel, texto em 14px (decisão da usuária em 01/11/2026).
- Última coluna "Ações": botões de ícone — lápis (editar) em `foreground`, lixeira em `destructive`.
- Paginação: **não foi desenhada**. É obrigatória (server-side); usar padrão do projeto abaixo da tabela e listar no relatório.
- Do protótipo, **não entram** — a API não tem o parâmetro ou a ação:
  - ícones de ordenação nas colunas;
  - botão "Filtro";
  - caixa de seleção em massa no cabeçalho;
  - ícone de olho ("visualizar") na lista de conteúdo.

## Status de registro

Texto simples na célula ("Ativo", "Inativo"), sem chip nem cor — é assim no frame.

## Dialog

- Cartão branco, raio de cartão, largura ⚠️ ~590px; título à esquerda e botão de fechar ("×") à direita.
- Uso atual: criar, editar e vincular professor. O cadastro e a edição de conteúdo **não** são diálogo (ver `screens.md` §4).
- Fundo `overlay` com desfoque. Nos frames internos o escurecimento cobre só o cartão de conteúdo; no Login, a tela inteira. Padrão do projeto: cobrir a tela inteira (comportamento do primitivo).

## ConfirmDestructiveDialog

Um componente só para desativar professor, excluir conteúdo e remover anexo. Não tem o botão "×" do frame "Excluir conteúdo" — fecha por "Cancelar" (pendência).

- Título com a ação ("Desativar professor").
- Ícone de escudo com "!" em `destructive`, centralizado.
- Texto com a consequência e o nome do item.
- Botões: "Cancelar" (`ghost-destructive`) à esquerda e a ação (`destructive`) à direita.
- O protótipo tem um campo de senha do administrador ("Somente administradores podem executar essa função. Por favor, digite sua senha para confirmar essa ação:"). **Não entra:** nenhum endpoint aceita a senha. Pendência de design e de backend.

## FileUpload

- Área com fundo `background`, borda **contínua** fina em `primary`, altura mínima de 96px (o frame tem ⚠️ ~175px; reduzido pela usuária em 01/11/2026), ícone de 28px e instrução em `text-sm`.
- Centro: ícone de upload em `primary` e a instrução (`hint`); o padrão é "Envie o documento arrastando para esta área ou selecionando no seu dispositivo.", e anexos e capa passam a própria, com os limites.
- **Só escolhe:** escolher ou soltar chama `onFilesChange` com a lista de arquivos; quem usa o componente decide quando enviar. No Bem-estar, os arquivos entram numa lista "a enviar" e sobem no "Salvar" (`screens.md`). Com `multiple` (anexos), vários de uma vez; sem `multiple` (capa), só o primeiro. O componente não conhece `kind` nem `caption` e não mostra progresso.
- `kind` vem do "Tipo de material" escolhido (PDF, Imagem, Vídeo), com o `accept` daquele tipo; o arquivo solto é conferido pelo tipo MIME em `components/wellbeing/media-file.ts` (`image/*` → `IMAGE`, `application/pdf` → `PDF`, `video/*` → `VIDEO`) e recusado se não bater com o tipo escolhido. `caption` não é enviada.
- Limites, conferidos antes do envio e de novo no backend: imagem 10 MB, PDF 50 MB, vídeo 500 MB (o "Máximo de 500 MB" do protótipo virou o teto do vídeo); capa JPEG/PNG/WebP até 5 MB. Recusas de vários arquivos aparecem numa lista, cada uma com o nome do arquivo.
- Listas de anexos ("Anexos enviados" e "Anexos a enviar"), uma linha por mídia com divisória `border`:
  - miniatura (48px) à esquerda — imagem mostra o próprio arquivo (`object-cover`; se não carregar, o ícone `src/assets/file-image.png` do Figma), PDF usa `file-pdf.png` do Figma, e vídeo, sem ícone no design, usa `Video` do lucide (pendência);
  - nome do arquivo como link em `text-base` (último segmento da URL de `file` — a API não tem campo de nome) e "Enviado dia dd/mm/aaaa · 2,4 MB · 8 páginas" em `text-xs` `muted-foreground` (tamanho e páginas só quando a API os tem);
  - lixeira em `destructive` à direita (`icon`).
  - item a enviar: ícone do tipo (sem prévia), nome sem link, "2,4 MB · Enviado ao salvar" ou, depois de recusado, "Não enviado: <motivo>" em `destructive`; `X` "Descartar <nome>" à direita.
- Progresso de envio não foi desenhado e o `fetch` não informa percentual: indicação indeterminada acima do rodapé do formulário, com "Enviando <nome> (2 de 3)…" (`ui-states`).

## Collapsible

`ui/collapsible.tsx`, sobre `@radix-ui/react-collapsible`: seção recolhível com gatilho de texto e chevron, fechada por padrão. Uso: "Avançado" no diálogo de modelo de IA, que abre sozinho quando o backend devolve erro num campo de dentro. Sem frame no Figma — padrão do projeto.

## StatCard (Dashboard)

- Cartão `bg-background`, raio de cartão, borda fina `border` e sombra leve `shadow-card` (`docs/design`, a confirmar no Figma), `p-4`, 16px entre cartões. Dashboard e Relatórios.
- Título `text-sm`, ícone de 16px em círculo de 32px, valor `text-2xl` e descrição `text-xs` (decisão da usuária em 01/11/2026: menor que o frame).
- Topo: título à esquerda e ícone dentro de um círculo cinza à direita.
- O protótipo só tem título e um texto em Lorem ipsum — **não desenhou o número**. Padrão do projeto: o valor em destaque no lugar do texto, com uma descrição curta abaixo.

## Fora do painel

Desenhados no protótipo, sem uso no escopo atual: cartão de perfil verde com foto e botões (Editar, Bloquear, Resetar Senha), modal de sucesso com avião de papel e os cartões médios e grandes do Dashboard.
