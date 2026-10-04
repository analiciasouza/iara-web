# Design do painel — referência do Figma

Material de design usado pelo subagente `frontend` para implementar as telas do painel. As regras de uso estão em [`../frontend-design-guidelines.md`](../frontend-design-guidelines.md); a leitura do design já conferida contra a API está na skill `iara-ui` (`.claude/skills/iara-ui/`) — aqui fica só o material de referência.

## O que há nesta pasta

| Arquivo | Conteúdo |
|---|---|
| `iara-design.pdf` | **Não versionado** (cerca de 4 MB, listado no `.gitignore`): cada dev mantém a cópia local nesta pasta. Documentação de design do Figma "Modelo base p/ gerenciador web". Páginas 1 a 11: app mobile (fora deste repositório). Páginas 12 a 17: gerenciador web, com os frames de 1440 × 1024 |
| `iara-ui-prompt.md` | Pedido que originou a skill `iara-ui`, com o conteúdo base anterior à conferência contra o projeto |

## O que pode entrar

| Arquivo | Conteúdo |
|---|---|
| `<tela>.png` | Frame exportado em 2x quando o PDF não bastar: `login.png`, `dashboard.png`, `teachers.png`, `wellbeing.png` |
| `<tela>-<estado>.png` | Variação desenhada da tela: `teachers-empty.png`, `login-error.png` |
| `<tela>-dark.png`, `<tela>-mobile.png` | Tema escuro e largura menor, se o Figma passar a ter |

## Convenções

- Nome de arquivo em inglês, minúsculo, em kebab-case, seguindo o glossário de `architecture/architecture-web.md` §0.1.
- A imagem mostra layout e texto; valor de cor e de medida lido de imagem é sempre "a confirmar no Figma". Os valores e o status de cada um ficam em `.claude/skills/iara-ui/references/tokens.md` até serem transcritos para `apps/frontend/src/styles.css`.
- Logo e ícone em SVG não ficam aqui: vão para `apps/frontend`, no momento em que forem usados.
- Material alterado no Figma é reexportado com o mesmo nome, no mesmo commit da mudança de código correspondente.
