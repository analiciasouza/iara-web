# As 4 telas do painel IARA

Para cada tela: frame de referência no PDF, o que entra, de onde vêm os dados e o que o protótipo tem e **não** entra. Campos conferidos em `src/api/types.gen.ts` — se o schema mudar, ele vence este arquivo.

Estados de tela e de mutação seguem `ui-states`; abaixo só o que é específico da tela.

## 1. Login — `/login` (Fase 1)

Frame: PDF §2.3, "Login".

- `AuthLayout`. Na coluna direita, de cima para baixo: logotipo IARA, título "Entrar", subtítulo "Acesse o painel de gestão do IARA".
- Campos no estilo lavanda: e-mail (ícone de envelope) e senha (ícone de cadeado + olho).
- Botão `default` de largura total: "Entrar".
- Texto final: "Não tem conta? Entre em contato com o desenvolvedor" — o trecho depois da pergunta aparece em `primary`. Texto como está no Figma, a confirmar.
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

- Rodapé do formulário: "Cancelar" + "Salvar alterações" (no protótipo, "Salvar Mudanças").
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

Frames: PDF §2.6, "Gerenciador de conteúdo".

**Lista**

- `PageHeader`: "Bem-estar", descrição.
- Cartão com título "Lista de módulos", botão `outline` "Cadastrar módulo" à direita do título (posição do frame) e `DataTable` paginada (`GET /wellbeing/modules/`).
- Colunas: Título (`title`), Categoria (`category`, pelo nome), Publicação (`is_published`, em texto: "Publicado" ou "Rascunho"), Ações.
- Ações de linha: editar e excluir.

**Criar e editar**

| Campo | Controle | Origem |
|---|---|---|
| `title` | campo lavanda | — |
| `summary` | campo lavanda | o protótipo tem só "Descrição" |
| `body` | textarea lavanda (markdown como texto puro) | — |
| `category` | Select com `GET /wellbeing/categories/` | o protótipo usa botões de opção em linha |
| `is_published` | Select "Publicado" / "Rascunho", no estilo do select "Visibilidade" | padrão do projeto |
| `position` | campo numérico | não desenhado |

- Endpoints: `POST /wellbeing/modules/`, `PATCH` e `DELETE /wellbeing/modules/{id}/`.
- `FileUpload` com rótulo "Adicionar anexo" e a lista de mídias do módulo. O upload (`POST /wellbeing/modules/{id}/media/`, `multipart`) exige o módulo já criado: no cadastro, a área de upload só aparece depois de salvar. Remoção: `DELETE /wellbeing/modules/{id}/media/{media_id}/`.
- Rodapé: "Cancelar" + "Salvar".
- Excluir: `ConfirmDestructiveDialog` "Excluir módulo".

Não entra:

| Protótipo | Motivo |
|---|---|
| Visibilidade "Público / Privado / Restrito" | Só existe `is_published` |
| Ação "visualizar" (olho) | Não há tela de visualização no escopo |
| Tamanho do arquivo na lista de anexos, "Máximo de 500 MB" | A API não devolve tamanho nem define limite |

## Fora de escopo

Relatórios, Cadastros, Notificações, Configurações, Logs e Suporte, Minha Conta (PDF §2.7) e o app mobile inteiro (PDF páginas 1 a 11).

## Textos do protótipo a não copiar

- "Remember me" (inglês).
- "solitação foi o enviada"; "Tíitulo"; "Complemto"; "Editar de conteúdo"; "Maximo"; "Titulo do Card".
- "Pesquisar usuário" na tela de conteúdo.
- Lorem ipsum nas descrições de página e nos cartões — escrever o texto real em pt-BR.
- "SVG" no lugar do ícone em itens do menu.
- "Usuários" e "Conteúdo" como nome de tela — no painel são "Professores" e "Bem-estar".

## Pendências de design (registrar no relatório, não decidir sozinho)

- Todo valor ⚠️ de `tokens.md`, incluindo a família da fonte e os valores de `foreground` e `input`.
- Contraste dos pares com `#0D9488` (`tokens.md`).
- Campo lavanda sem rótulo visível (`components.md`).
- Tema escuro e larguras além de 1440 px — não desenhados.
- Biblioteca de ícones e os ícones dos três itens do menu.
- SVG do logotipo IARA, do logo CESMAC/CITEC e da ilustração do Login.
- Rótulo, ícone e formato dos três números do Dashboard.
- Paginação da tabela e os campos `kind` e `caption` do upload — não desenhados.
- Dependem de backend: pesquisa, filtro e ordenação nas listas; senha do administrador na confirmação; limite de tamanho do upload.
- Onde fica o cadastro de instituição (`POST /institutions/`) — sem tela própria (`TODO.md`, Fase 3).
