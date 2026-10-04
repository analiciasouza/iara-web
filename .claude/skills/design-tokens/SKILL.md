---
name: design-tokens
description: Mantém cor, tipografia, espaçamento e raio como tokens semânticos em src/styles.css, vindos do Figma e consumidos só por utilitário Tailwind — sem hexadecimal, valor arbitrário ou variante dark: em componente. Use sempre que for escrever ou revisar classe de estilo, cor ou tema no apps/frontend.
user-invocable: false
---

# design-tokens

Regra completa está em [`docs/frontend-design-guidelines.md`](../../../docs/frontend-design-guidelines.md) §2 — leia se houver dúvida. Esta skill é o passo a passo de aplicação.

## Passo a passo

1. Antes de estilizar, procurar o token em `src/styles.css`. Existe → usar o utilitário (`bg-primary`, `text-muted-foreground`, `border-border`).
2. Não existe → adicionar em `src/styles.css`, nas três partes, com o valor copiado do Figma (nunca aproximado):

   ```css
   :root {
   	--primary: <valor do Figma>;
   	--primary-foreground: <valor do Figma>;
   }

   :root[data-theme="dark"] {
   	--primary: <valor do tema escuro no Figma>;
   	--primary-foreground: <valor do tema escuro no Figma>;
   }

   @theme inline {
   	--color-primary: var(--primary);
   	--color-primary-foreground: var(--primary-foreground);
   }
   ```

3. Nomear pelo papel, no vocabulário shadcn (`background`, `foreground`, `card`, `popover`, `primary`, `secondary`, `muted`, `accent`, `destructive`, `border`, `input`, `ring`, com o par `-foreground`). Nunca pelo aspecto (`green`, `lagoon`).
4. Toda cor de fundo nova nasce com o par `-foreground` e com contraste conferido (skill `ui-accessibility`).
5. Espaçamento, tamanho de fonte e raio usam a escala do Tailwind. Valor do Figma fora da escala → declarar a escala em `@theme` uma vez, não usar `p-[13px]` na tela.
6. Tema escuro troca pelo valor da variável — nunca `dark:` em componente. Se o Figma não desenhou o tema escuro para o token, parar e sinalizar.
7. Token ou classe global que deixou de ser usado sai de `styles.css` no mesmo diff.

## Checagem antes de terminar

Em `apps/frontend`, os dois comandos abaixo não encontram nada:

```bash
grep -rnE "#[0-9a-fA-F]{3,8}\b|rgba?\(|\[var\(--|-\[[0-9.]+(px|rem|em)\]" src/components src/routes --include=*.tsx
grep -rnE "\bdark:" src/components src/routes --include=*.tsx
```
