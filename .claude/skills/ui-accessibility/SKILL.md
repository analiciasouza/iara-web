---
name: ui-accessibility
description: Aplica o piso de acessibilidade WCAG 2.1 AA do painel — HTML semântico, rótulo em todo campo, foco visível, operação por teclado, contraste e anúncio de mudança assíncrona. Use sempre que for criar ou revisar componente, formulário, tabela ou tela no apps/frontend.
user-invocable: false
---

# ui-accessibility

Regra completa está em [`docs/frontend-design-guidelines.md`](../../../docs/frontend-design-guidelines.md) §5 — leia se houver dúvida. Esta skill é o passo a passo de aplicação.

## Passo a passo

1. Escolher o elemento pelo papel: `button` para ação, `Link`/`a` para navegação, `table` com `th scope` para dado tabular. Nunca `div`/`span` com `onClick`.
2. Um `h1` por tela, títulos sem pular nível, regiões com `header`, `nav`, `main`.
3. Todo campo tem `label` associado (`htmlFor`/`id`). Com erro: `aria-invalid` no campo e a mensagem ligada por `aria-describedby`.
4. Botão só com ícone tem `aria-label` em pt-BR; ícone decorativo tem `aria-hidden`.
5. Foco visível em todo elemento interativo, com o token `ring`. Nunca `outline-none` sem substituto.
6. Percorrer a tela só com teclado: ordem do Tab igual à visual, `Enter`/`Espaço` acionam, `Esc` fecha modal e menu, foco volta ao elemento que abriu. O primitivo Radix já faz isso — não reimplementar nem remover.
7. Conferir contraste dos pares de token usados: 4,5:1 para texto, 3:1 para texto grande, ícone e borda de controle. Par do Figma abaixo disso → sinalizar à usuária, não trocar a cor sozinho.
8. Status nunca só por cor: acompanhar de texto ou ícone.
9. Toast e erro de formulário que aparece depois do envio ficam em região `aria-live` (`role="status"` ou `role="alert"`).
10. Animação e transição ficam sob `motion-safe:` ou são desligadas em `prefers-reduced-motion`.

## Checagem antes de terminar

Os testes encontram os elementos por papel e nome acessível (`getByRole`, `getByLabelText`) — precisar de `getByTestId` para um controle é sinal de que falta rótulo ou semântica. `grep -rn "outline-none" src` só aparece junto de um estilo de foco substituto.
