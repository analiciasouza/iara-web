# As 7 telas do painel IARA

Para cada tela: frame de referência no PDF, o que entra, de onde vêm os dados e o que o protótipo tem e **não** entra. Campos conferidos em `src/api/types.gen.ts` — se o schema mudar, ele vence este arquivo.

Estados de tela e de mutação seguem `ui-states`; abaixo só o que é específico da tela.

## 1. Login — `/login` (Fases 1 e 5)

Frame: Figma "Modelo base p/ gerenciador web" — "Login" (node `1:2`); no PDF, §2.3. Implementado no `AuthLayout` na Frontend Fase 5.

- `AuthLayout`. Na coluna direita, de cima para baixo: logotipo IARA (`src/assets/iara-logo.svg`), título "Entrar", subtítulo "Acesse o painel de gestão do IARA".
- Campos lavanda com rótulo acima (`components.md`): e-mail (ícone `Mail`) e senha (ícone `Lock` + botão "Mostrar senha" com `Eye`/`EyeOff` e `aria-pressed`). Os ícones são os do lucide, padrão do CITEC no próprio Figma.
- Botão `default` de largura total: "Entrar".
- Texto final: "Não tem conta? Entre em contato com o desenvolvedor", o trecho depois da pergunta em `primary`. É texto, não link: não há destino definido.
- Dados: `POST /auth/token/` (`email`, `password`); depois `GET /auth/me/` para conferir `role`.
- Específico da tela: credencial inválida e usuário que não é `ADMIN` mostram alerta no formulário; sessão expirada mostra aviso ao voltar para o login.

Não entra:

| Protótipo | Motivo |
|---|---|
| Caixa "Remember me" | "Lembrar-me" está fora do MVP (`prd.md` §4.6) |
| Link "Esqueci minha senha" e modal "Esqueci a senha" | Recuperação de senha fora do MVP (`prd.md` §7) |
| Modais "Criar conta" e "Solicitação enviada" | Auto-cadastro fora do MVP (`prd.md` §7) |

## 2. Dashboard — `/` (Fase 2)

Frame: PDF §2.4 (só o estilo dos cartões pequenos; o conteúdo é Lorem ipsum).

- `AdminLayout`; `PageHeader` com título "Dashboard" e descrição curta, sem botão.
- Uma linha com **três** `StatCard` (o protótipo tem quatro), um por campo de `GET /reports/summary/`:

  | Campo | Significado |
  |---|---|
  | `active_teachers` | professores ativos |
  | `lesson_plans_generated` | planos de aula gerados |
  | `success_rate` | taxa de sucesso da geração |

- Rótulo, ícone e formato de cada número não foram desenhados: padrão do projeto, a confirmar.

Não entra: os cartões médios e grandes do protótipo (não há dado para eles — `prd.md` §4.5).

## 3. Professores — `/teachers` (Fase 3)

Frames: PDF §2.5, "Gerenciador de usuários" (lista e modais; o perfil não entra).

**Lista**

- `PageHeader`: "Professores", descrição, botão `outline` "Cadastrar professor".
- Cartão com título "Lista de professores" e `DataTable` paginada pela API (`GET /teachers/`, `page` e `page_size`).
- Colunas: Nome (`name`), E-mail (`email`), Status (`is_active`, em texto), Criado em (`created_at`), Ações.
- Ações de linha: editar (lápis) e desativar (lixeira em `destructive`). Professor inativo pode ser reativado pela edição.

**Criar e editar** — em `Dialog`, na própria rota (não há sub-rota de perfil).

| Ação | Endpoint | Campos |
|---|---|---|
| Criar | `POST /teachers/` | `name`, `email` |
| Editar | `PATCH /teachers/{id}/` | `name`, `is_active` (e-mail não é editável) |
| Desativar | `PATCH /teachers/{id}/` com `is_active: false` | `ConfirmDestructiveDialog` "Desativar professor" |
| Vincular a instituição | `POST /institutions/{id}/memberships/` (por e-mail do professor) | Select com `GET /institutions/` |

- Rodapé do formulário: "Cancelar" + "Cadastrar" no cadastro e "Salvar alterações" na edição (no protótipo, "Salvar Mudanças" nos dois; o cadastro mudou na Fase 5).
- Vincular é uma ação separada, não um campo do formulário: a listagem não devolve os vínculos do professor e não há endpoint para desvincular.

Não entra:

| Protótipo | Motivo |
|---|---|
| Tela "Perfil do usuário" com cartão verde, foto, ID e último login | A API só tem `id`, `email`, `name`, `role`, `is_active`, `created_at` |
| CPF/CRM/CNPJ, gênero, tipo de conta e todo o bloco "Endereço" | Não existem na API |
| Coluna "Nível" | Toda linha de `/teachers/` é professor |
| "Deletar usuário", "Bloquear" e "Resetar Senha" | Não há `DELETE` nem redefinição de senha; desativar é o que existe |
| Pesquisa, filtro, ordenação, seleção em massa | Ver `components.md` e `layout.md` |

## 4. Bem-estar — `/wellbeing` (Fase 4)

Frames: Figma "Modelo base p/ gerenciador web" — "Contúdo" (lista), "adc conteudo" (cadastro), "editar" e "Excluir conteúdo"; no PDF, §2.6 "Gerenciador de conteúdo".

Título da página e item de menu são "Bem-estar"; dentro da tela os textos seguem o Figma, com "conteúdo": "Lista de conteúdo", "Cadastrar conteúdo", "Cadastro de conteúdo", "Editar conteúdo". Exclusão em "Excluir conteúdo"/"Excluir" (o Figma diz "Deletar"; trocado por ser o termo de pt-BR, Fase 5).

**Lista**

- `PageHeader`: "Bem-estar", descrição.
- Cartão com título "Lista de conteúdo", botão `outline` "Cadastrar conteúdo" à direita do título, com o ícone `Plus` (o frame tem `UserPlus`, sobra da tela de usuários; trocado na Fase 5), e `DataTable` paginada (`GET /wellbeing/modules/`).
- Colunas: Capa (`cover`, miniatura 16:9 decorativa ou "Sem capa"; padrão do projeto), Título (`title`, em negrito), Categoria (`category`, pelo nome), Visibilidade (`is_published`: "Publicado" ou "Rascunho"), Ações. As células de Categoria e Visibilidade repetem o rótulo em negrito antes do valor ("Categoria: …").
- Ações de linha: editar (lápis) e excluir (lixeira).

**Cadastro e edição** — formulário **dentro do cartão, no lugar da lista**; não é diálogo nem rota nova (estado local da rota). Título do cartão: "Cadastro de conteúdo" ou "Editar conteúdo".

| Campo | Rótulo | Controle | Origem |
|---|---|---|---|
| `title` | Título | campo lavanda | Figma |
| `summary` | Resumo | campo lavanda | além do Figma, mantido |
| `body` | Conteúdo (Markdown) | textarea lavanda (markdown como texto puro) | além do Figma, mantido |
| `link_title` | Título do link | campo lavanda, visível com "Tipo de material" = Link | padrão do projeto |
| `link_url` | Link (URL) | campo lavanda ao lado do título do link, com a dica "Ex.: vídeo do YouTube. Use https://" | padrão do projeto |
| `category` | Categoria | botões de opção em linha, com `GET /wellbeing/categories/` | Figma |
| `is_published` | Visibilidade | select em pílula, "Publicado" / "Rascunho": cinza (`filled-secondary`) no cadastro, verde (`filled-primary`) na edição | Figma |
| `position` | Posição | campo numérico, na seção recolhível "Avançado" | além do Figma, mantido |

- Endpoints: `POST /wellbeing/modules/`, `PATCH` e `DELETE /wellbeing/modules/{id}/`.
- Link: opcional; URL e título vão juntos, e os dois vazios removem o link. Com link gravado, abaixo do campo aparece "Link salvo: <título>", abrindo em nova aba (padrão do projeto). A tabela da lista não mostra o link.
- Formulário compacto (padrão do projeto, decisão da usuária em 01/11/2026): campos no tamanho padrão do painel (`components.md`); Categoria e Visibilidade lado a lado a partir de `md`, com as categorias em duas colunas. "Avançado" usa o `Collapsible`, no padrão do "Avançado" de Modelo de IA: começa fechado e abre quando há erro em "Posição".
- Salvar de uma vez (decisão da usuária em 12/11/2026, padrão do projeto): capa e anexos aparecem desde o cadastro, e nada sobe ao escolher. "Salvar" encadeia criar/editar o conteúdo → enviar a capa → enviar cada anexo, um por vez, com progresso "Enviando <nome> (2 de 3)…" acima do rodapé; tudo enviado, volta para a lista com "Conteúdo <título> cadastrado." ou "atualizado.". Arquivo recusado não desfaz o conteúdo: o formulário segue aberto em edição, com o alerta "Conteúdo <título> cadastrado, mas N arquivos não foram enviados…" e só os recusados na lista, cada um com o motivo, para o próximo "Salvar".
- Ordem dos blocos: dados do conteúdo, "Tipo de material", anexos, capa, "Avançado".
- "Tipo de material" (select `field`, placeholder "Selecione o tipo"): Link → "Título do link" e "Link (URL)", com "Link salvo"; PDF, Imagem e Vídeo → `FileUpload` "Adicionar PDF"/"imagem"/"vídeo" com o `accept` e o limite do tipo. O link é único por conteúdo (limite do model): com link salvo a opção vira "Trocar link" e o select já abre nela; erro num campo do link volta o select para Link. Vários links exigiriam mudar model e API — escopo novo, não decidido.
- Capa (padrão do projeto, sem frame): é a imagem do card no app, separada do "Tipo de material". Com o tipo Imagem escolhido, a seção some (decisão da usuária em 13/11/2026): a capa escolhida e ainda não enviada é descartada, e a já salva continua. Prévia 16:9 de até 320px "Capa atual do conteúdo" com `ghost-destructive` "Remover capa" (confirmação "Remover capa", remove na hora); a capa escolhida mostra a prévia local "Nova capa, enviada ao salvar", o nome, o tamanho e "Descartar nova capa". `FileUpload` "Adicionar capa"/"Trocar capa", JPEG/PNG/WebP até 5 MB. Endpoint `POST`/`DELETE /wellbeing/modules/{id}/cover/`.
- Anexos: "Anexos enviados" (por nome de arquivo, com remoção) e "Anexos a enviar" (`components.md`). Upload `POST /wellbeing/modules/{id}/media/`, `multipart` com `kind` e `file`. Remoção: `DELETE /wellbeing/modules/{id}/media/{media_id}/`, com confirmação "Remover anexo", na hora. Durante o "Salvar", escolher, descartar e remover ficam travados.
- Rodapé do cartão: "Cancelar" (volta para a lista) + "Salvar", em `FormActions` `variant="page"`.
- Sem categoria cadastrada, carregando ou com erro ao carregar categorias, o formulário não aparece: fica o estado e o botão "Voltar para a lista" (não desenhado).
- Excluir: `ConfirmDestructiveDialog` "Excluir conteúdo".

**Categorias** — sem frame no Figma, padrão do projeto (decisão da usuária em 26/10/2026), no modelo da tela de Instituições.

- No mesmo cartão, abaixo da lista de conteúdo e só no modo lista: `DataTable` "Categorias" sem paginação (todas numa página), colunas Nome (negrito), Status ("Ativa"/"Inativa") e Ações: editar (lápis), desativar (`Ban`, só na ativa) e excluir (lixeira), as duas últimas em `ghost-destructive`; botão `outline` "Cadastrar categoria" (ícone `Plus`).
- Cadastro em `Dialog` com um campo, "Nome da categoria" (`POST /wellbeing/categories/`); edição em `Dialog` com nome e Status (`PATCH`) — reativar é por aqui. "Desativar categoria" e "Excluir categoria" em `ConfirmDestructiveDialog`; a recusa por conteúdo vinculado aparece na confirmação.
- Carregando e erro das categorias ficam na lista de conteúdo, que já depende delas; a tabela de categorias só aparece com a lista carregada.

Não entra:

| Protótipo | Motivo |
|---|---|
| Visibilidade "Público / Privado / Restrito" | Só existe `is_published` |
| Ação "visualizar" (olho) | Não há tela de visualização no escopo |
| Senha do administrador e "×" no diálogo "Excluir conteúdo" | Nenhum endpoint aceita a senha; o "×" é pendência |

## 5. Configurações — `/settings` (seção Modelo de IA, Fase IA-4)

**Sem frame no Figma** — padrão do projeto, montado com tokens e primitivos existentes e aprovado pela usuária (`frontend-design-guidelines.md` §7). Se o Figma ganhar o frame, ele vence. Código em `components/ai-providers/`; contrato em `/ai/providers/` (`architecture-web-backend-api.md` §6.1).

- Tela própria desde 25/10/2026; desde 01/11/2026 é "Configurações", na base do menu, por decisão da usuária. `PageHeader` "Configurações" com o botão `outline` "Adicionar modelo"; no `ContentCard`, título "Modelo de IA", aviso fixo de impacto no aplicativo (`AIModelImpactWarning`), cartão e tabela. Página da tabela na URL (`?page=`), como em Professores.
- Cartão "Em uso" (mesma caixa do `StatCard`): nome, tipo, modelo e chave mascarada. Lê o ativo da página 1 — a API lista o ativo primeiro.
- Tabela "Modelos cadastrados" (`DataTable`): Nome, Tipo, Modelo, Chave, Status em texto ("Em uso"/"Inativo") e ações "Ativar" (com texto), editar e excluir. O ativo não tem "Ativar" nem lixeira.
- Chave: `••••1234`; `••••` para chave curta; `null` vira "Chave ilegível, cadastre de novo" em `destructive`.
- Diálogo de cadastro/edição: tipo (preenche a URL padrão só se a URL atual ainda for a padrão), nome, URL, chave (senha; em branco na edição mantém a atual), modelo (select de `/models/` com "Outro modelo…" e campo livre de reserva), "Testar conexão" com resultado em `aria-live`, e "Avançado" em `Collapsible` (`Switch` de JSON, tempo limite, preços).
- "Cadastrar" salva o provedor inativo e o diálogo segue em modo edição; com alteração não salva, o botão vira "Salvar e testar". Excluir usa `ConfirmDestructiveDialog`; ativar não pede confirmação (`StatusNotice`).
- Estados: vazio "Nenhum modelo de IA configurado", "Nenhum modelo em uso" quando há cadastrados sem ativo, skeleton e `ErrorState`.

## 6. Instituições — `/institutions`

**Sem frame no Figma** — padrão do projeto, igual à lista de Professores. Tela própria por decisão da usuária (25/10/2026).

- `PageHeader`: "Instituições", descrição, botão `outline` "Cadastrar instituição" (ícone `Plus`). No menu, ícone `Building2`, entre Professores e Bem-estar.
- Cartão com `DataTable` "Lista de instituições" (`GET /institutions/`, página na URL): Nome, Status ("Ativa"/"Inativa"), Criada em e Ações: editar (lápis), desativar (`Ban`, só na ativa) e excluir (lixeira), as duas últimas em `destructive` e com `ConfirmDestructiveDialog`. Reativar é pela edição. A recusa de excluir com professor vinculado aparece na confirmação.
- Cadastro em `Dialog` com um campo, "Nome da instituição" (`POST /institutions/`); edição em `Dialog` com nome e Status (`PATCH`). O vínculo com o professor continua no diálogo de Professores.

## 7. Relatórios — `/reports`

**Sem frame no Figma** — padrão do projeto, com `StatCard`, `DataTable` e o campo lavanda. Tela própria por decisão da usuária (25/10/2026).

- `PageHeader` "Relatórios" sem botão. No menu, ícone `BarChart3`, logo depois do Dashboard.
- Filtros no topo do cartão: "Data inicial" e "Data final" (`Input type="date"`) e "Instituição" (`Select` com "Todas as instituições"). Erro de período abaixo da data final, em `destructive`.
- "Planos de aula" (`h2`, botões `outline` "Exportar CSV" e "Exportar Excel" com `Download`; um arquivo por vez): cinco `StatCard` com título `h3` e, abaixo, duas tabelas simples lado a lado em telas largas, "Por disciplina" e "Por série".
- "Uso por professor": `DataTable` com Professor, E-mail, Instituições, Status, Planos no período, Concluídos e Último plano ("Nunca gerou" quando não há); "Exportar CSV" e "Exportar Excel" no lugar do botão de cadastro.

## Fora de escopo

Relatórios, Cadastros, Notificações, Configurações, Logs e Suporte, Minha Conta (PDF §2.7) e o app mobile inteiro (PDF páginas 1 a 11).

## Textos do protótipo a não copiar

- "Remember me" (inglês).
- "solitação foi o enviada"; "Tíitulo"; "Complemto"; "Editar de conteúdo"; "Maximo"; "Titulo do Card".
- "Pesquisar usuário" na tela de conteúdo.
- Lorem ipsum nas descrições de página e nos cartões — escrever o texto real em pt-BR.
- "SVG" no lugar do ícone em itens do menu.
- "Usuários" e "Conteúdo" como nome de tela e item de menu — no painel são "Professores" e "Bem-estar" (os textos internos de Bem-estar usam "conteúdo", §4).

## Pendências de design (registrar no relatório, não decidir sozinho)

- Todo valor ⚠️ de `tokens.md`, incluindo a família da fonte; "Texto claro" `#FBFBFB` do Figma não aplicado.
- Tema escuro e larguras além de 1440 px — não desenhados.
- Ícones dos itens do menu ("Configurações" usa `Settings` do lucide); ícone de vídeo da lista de anexos (usa `Video` do lucide).
- SVG do logo CESMAC/CITEC. O logotipo IARA e a ilustração do Login estão em `src/assets/` desde a Fase 5; o `Sidebar` usa o logotipo em PNG (1x/2x/3x); a `Topbar` não repete o nome.
- Rótulo, ícone e formato dos três números do Dashboard.
- Telas "Instituições" e "Relatórios" inteiras — sem frame no Figma.
- Tela "Modelo de IA" inteira (cartão, tabela, diálogo, "Avançado", textos e URLs padrão) — sem frame no Figma; URLs de Gemini e Anthropic a conferir na documentação dos provedores.
- Bem-estar, diferenças do frame: diálogo de exclusão sem o "×"; "Cancelar" do rodapé em semibold.
- Bem-estar, não desenhados: "Tipo de material" e os campos do link com o "Link salvo", confirmação "Remover anexo", estados vazio/carregando/erro, progresso do upload; paginação das tabelas; capa inteira (coluna, prévia, envio e remoção); lista de anexos a enviar e o "Salvar" de uma vez com falha parcial.
- Conferência das telas rodando no navegador contra os frames — a de Bem-estar foi feita pelo código e pelas imagens exportadas.
- Dependem de backend: pesquisa, filtro e ordenação nas listas; senha do administrador na confirmação; criação de categoria de bem-estar.
- Onde fica o cadastro de instituição (`POST /institutions/`) — sem tela própria (`TODO-frontend.md`, Fase 3).

Resolvido na Fase 4: campo lavanda com rótulo visível acima (decisão da usuária); valores de `foreground`, `input`, `destructive` e `muted-foreground`; `kind` deduzido do arquivo e `caption` fora do upload.
