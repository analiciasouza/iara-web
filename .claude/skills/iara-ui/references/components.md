# Componentes do painel IARA

Aparência de cada componente no design. Primitivos interativos vêm do shadcn, em `src/components/ui/`; componentes do painel ficam em `src/components/` (regras em `figma-to-code` e `frontend-design-guidelines.md` §3).

Os primitivos seguem o padrão shadcn, copiados à mão para `src/components/ui/` — não há `components.json` nem CLI do shadcn. As variantes usam `class-variance-authority` e os ícones vêm de `lucide-react`. A aparência abaixo é aplicada no arquivo copiado, como `variant`.

Medidas ⚠️ são lidas de imagem (ver `tokens.md`).

## Button

Todos em pílula, altura ⚠️ ~44px.

| `variant` | Visual | Uso no painel |
|---|---|---|
| `default` | `bg-primary text-primary-foreground` | Entrar, Salvar, Salvar alterações |
| `outline` | borda e texto `primary`, fundo branco, ícone à esquerda | Cadastrar professor, Cadastrar módulo |
| `outline-destructive` | borda e texto `destructive`, fundo branco | Cancelar em formulário |
| `destructive` | `bg-destructive text-destructive-foreground` | ação do modal de confirmação (Desativar, Excluir) |
| `ghost-destructive` | só texto `destructive` | Cancelar dentro do modal de confirmação |
| `ghost` + `size="icon"` | só ícone, sem fundo | ações de linha da tabela, fechar modal, mostrar senha |

- Par de ações do formulário: alinhado à direita, "Cancelar" (`outline-destructive`) antes da ação principal (`default`).
- Contraste do texto em `default` e `outline`: ver "Contraste" em `tokens.md`.

## Campos

O design tem **dois estilos**:

| Estilo | Visual | Onde o design usa |
|---|---|---|
| Lavanda | fundo `background`, sem borda marcada, sombra curta para baixo, texto de dica dentro do campo, ícone opcional à esquerda | Login, modal de confirmação, formulário de conteúdo |
| Contorno | fundo branco, borda `input`, rótulo acima | formulário de usuário |

- Altura ⚠️ ~44px, raio de campo.
- Campo de senha: ícone de cadeado à esquerda e botão de olho à direita.
- Select: chevron à direita. No formulário de conteúdo o select aparece **preenchido** (`bg-primary text-primary-foreground` com valor escolhido, cinza sem valor).
- Textarea: estilo lavanda, altura ⚠️ ~150px.
- **Divergência a sinalizar:** o estilo lavanda foi desenhado sem rótulo visível, só com a dica dentro do campo. `ui-accessibility` passo 3 exige `label` associado. Não resolver sozinho — avisar a usuária com as opções (rótulo visível acima, ou rótulo só para leitor de tela).
- Estado de erro e de foco não foram desenhados: padrão de `ui-accessibility` e `backend-form-errors`.

## Formulário

- Seções com título de seção ("Informações de perfil") e grade de colunas com espaço ⚠️ de ~16px.
- O protótipo tem muito mais campos do que a API; os campos reais de cada formulário estão em `screens.md`.

## DataTable

- Título de seção acima, à esquerda; na lista de conteúdo, o botão `outline` de cadastro fica à direita dele.
- Cabeçalho: faixa `bg-primary-strong text-primary-strong-foreground`, **reta e de ponta a ponta do cartão** (sem cantos arredondados), altura ⚠️ ~76px.
- Linhas: fundo branco, divisória `border`, altura ⚠️ ~58px.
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
- Fundo `overlay` com desfoque. Nos frames internos o escurecimento cobre só o cartão de conteúdo; no Login, a tela inteira. Padrão do projeto: cobrir a tela inteira (comportamento do primitivo).

## ConfirmDestructiveDialog

Um componente só para desativar professor, excluir módulo e remover mídia.

- Título com a ação ("Desativar professor").
- Ícone de escudo com "!" em `destructive`, centralizado.
- Texto com a consequência e o nome do item.
- Botões: "Cancelar" (`ghost-destructive`) à esquerda e a ação (`destructive`) à direita.
- O protótipo tem um campo de senha do administrador ("Somente administradores podem executar essa função. Por favor, digite sua senha para confirmar essa ação:"). **Não entra:** nenhum endpoint aceita a senha. Pendência de design e de backend.

## FileUpload

- Área com fundo `background`, borda **contínua** fina em `primary`, raio de campo, altura ⚠️ ~170px.
- Centro: ícone de upload em `primary` e o texto "Envie o documento arrastando para esta área ou selecionando no seu dispositivo."
- O protótipo mostra "Máximo de 500 MB por arquivo". **Não entra:** o backend não define limite de tamanho. Pendência.
- O endpoint exige `kind` (`IMAGE`, `PDF`, `VIDEO`) e aceita `caption`; o protótipo não desenhou esses dois campos — padrão do projeto, avisar no relatório.
- Lista de anexos abaixo, uma linha por mídia com divisória `border`: ícone do tipo à esquerda, texto principal, linha auxiliar em `muted-foreground` e lixeira em `destructive` à direita.
  - O protótipo mostra nome do arquivo, tamanho e "Enviado dia…". A API devolve `kind`, `file` (URL), `caption` e `created_at`: mostrar legenda (ou tipo), e a data de envio. Tamanho não existe.
- Progresso de envio não foi desenhado e o `fetch` não informa percentual: indicação indeterminada (`ui-states`).

## StatCard (Dashboard)

- Cartão `bg-background`, raio de cartão, sombra curta para baixo.
- Topo: título à esquerda e ícone dentro de um círculo cinza à direita.
- O protótipo só tem título e um texto em Lorem ipsum — **não desenhou o número**. Padrão do projeto: o valor em destaque no lugar do texto, com uma descrição curta abaixo.

## Fora do painel

Desenhados no protótipo, sem uso no escopo atual: cartão de perfil verde com foto e botões (Editar, Bloquear, Resetar Senha), modal de sucesso com avião de papel, grupo de botões de opção em linha (Categoria) e os cartões médios e grandes do Dashboard.
