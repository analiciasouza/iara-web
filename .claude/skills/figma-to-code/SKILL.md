---
name: figma-to-code
description: Transforma um frame do Figma em tela ou componente do painel sem inventar layout — inventaria o frame, mapeia para tokens e primitivos existentes e confere o resultado contra o design. Use sempre que for implementar ou revisar tela ou componente visual no apps/frontend.
user-invocable: false
---

# figma-to-code

Regra completa está em [`docs/frontend-design-guidelines.md`](../../../docs/frontend-design-guidelines.md) §1, §3 e §6 — leia se houver dúvida. Esta skill é o passo a passo de aplicação.

## Passo a passo

1. Obter o frame da tela (link ou exportação indicada pela usuária). Sem acesso ao frame, parar e pedir — nunca implementar de memória nem inventar layout.
2. Confirmar que a tela está no escopo travado (Login, Dashboard, Professores, Bem-estar). Frame de outra tela é escopo novo — sinalizar.
3. Inventariar o frame antes de escrever código:
   - componentes usados e suas variantes;
   - tokens de cor, tipografia, espaçamento e raio;
   - textos exatos (pt-BR);
   - o que **não** foi desenhado: carregando, vazio, erro, foco, largura menor.
4. Mapear cada item do inventário para o que já existe: token em `src/styles.css` (skill `design-tokens`), primitivo em `src/components/ui/`, componente em `src/components/`. Só criar o que faltar.
5. Primitivo interativo que falta vem do shadcn (`bunx shadcn@latest add <nome>`), ajustado ao Figma no próprio arquivo copiado — nunca escrito do zero, nunca sobrescrito por `className` em cada uso.
6. Bloco visual que aparece pela segunda vez vira componente em `src/components/`, com o mesmo nome do componente do Figma (em inglês); variação visual vira `variant`.
7. Margem de página, cabeçalho e navegação vêm do layout raiz — a tela não os redefine.
8. Para o que o frame não desenhou, aplicar os padrões das skills `ui-states` e `ui-accessibility` e listar no relatório o que foi padrão, não Figma.
9. Divergência entre o Figma e uma regra do projeto (contraste, escopo, estado ausente): avisar a usuária com as opções — nem seguir calado, nem "corrigir" o design.

## Checagem antes de terminar

Comparar a tela rodando (`bun run dev`) com o frame, lado a lado: espaçamento, tipografia, cor, alinhamento e texto. Relatar toda diferença que sobrou e o motivo. Nenhum componente interativo escrito do zero no diff.
