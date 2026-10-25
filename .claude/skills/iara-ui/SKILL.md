---
name: iara-ui
description: Design visual do painel administrativo IARA — cores, tipografia, layout, componentes e as 7 telas, já conferidos contra a API. Use antes de criar ou alterar qualquer tela, layout ou componente visual em apps/frontend.
user-invocable: false
---

# iara-ui

Descreve **o que o design é**. O **como aplicar** fica nas skills de processo — esta skill não repete a regra delas, só aponta.

Fonte: Figma "Modelo base p/ gerenciador web", documentado em `docs/design/iara-design.pdf` (páginas 12 a 17; as páginas 1 a 11 são o app mobile, fora deste repositório).

## Precedência

1. **O frame do Figma vence esta skill.** Diferença encontrada → corrigir aqui no mesmo diff.
2. **Esta skill não substitui o frame.** A regra de `figma-to-code` (passo 1) continua valendo: sem acesso ao frame da tela, parar e pedir.
3. **Docs e skills de processo vencem esta skill** no que é regra: [`frontend-design-guidelines.md`](../../../docs/frontend-design-guidelines.md), `docs/prd.md` §5 e `architecture-web.md` §6.1 e Parte III.
4. **Valor marcado ⚠️ foi lido de imagem**: é "a confirmar no Figma". Nunca trocar por outro valor estimado nem remover a marca sem confirmação da usuária.

## O que está em cada arquivo

| Tarefa | Ler |
|---|---|
| Tema, cor, fonte, raio, contraste | [`references/tokens.md`](references/tokens.md) |
| Tela interna, menu, barra superior, cabeçalho de página, rodapé | [`references/layout.md`](references/layout.md) |
| Criar ou estilizar componente | [`references/components.md`](references/components.md) |
| Implementar Login, Dashboard, Relatórios, Professores, Instituições, Bem-estar ou Modelo de IA | [`references/screens.md`](references/screens.md) |

## Regras próprias desta skill

1. **Dois layouts, só:** `AuthLayout` (Login) e `AdminLayout` (as outras seis). Nenhuma tela monta menu, barra superior ou rodapé próprios.
2. **A API decide o conteúdo, o design decide a aparência.** Campo, coluna ou ação que o protótipo mostra e `src/api/types.gen.ts` não tem não entra — o corte já feito está em `references/screens.md`.
3. **O protótipo é genérico** ("Usuários", "Conteúdo") e tem nove itens de menu; o painel tem sete telas. O mapeamento está em `references/screens.md`.
4. **Texto do protótipo com erro ou em Lorem ipsum não é copiado** — lista em `references/screens.md`.
5. **O que esta skill marca como "padrão do projeto" não foi desenhado**: listar no relatório da tarefa, como pede `figma-to-code` passo 8.

## Regras que vivem em outra skill

| Assunto | Skill dona |
|---|---|
| Nome de token, três camadas em `styles.css`, proibição de hex/valor arbitrário/`dark:`, `grep` de checagem | `design-tokens` |
| Inventário do frame, primitivo shadcn, escopo travado, comparação lado a lado | `figma-to-code` |
| Carregando, vazio, erro, com dados; progresso e confirmação de mutação | `ui-states` |
| Semântica, rótulo, foco, teclado, contraste mínimo, `aria-live` | `ui-accessibility` |
| Erro de validação no campo, paginação server-side | `backend-form-errors` |

## Checagem antes de terminar

- A tela usa `AdminLayout` ou `AuthLayout`, sem estrutura de página própria.
- Todo campo, coluna e ação existe em `types.gen.ts`.
- O relatório lista o que veio de "padrão do projeto" e as pendências de design tocadas (`references/screens.md`).
- As checagens de `design-tokens`, `figma-to-code`, `ui-states` e `ui-accessibility` foram rodadas.
