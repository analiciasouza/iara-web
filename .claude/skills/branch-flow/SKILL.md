---
name: branch-flow
description: Cria branch nova seguindo o fluxo do projeto — sempre a partir de uma develop atualizada, nunca de main, com nome no padrão <tipo>/<descricao-em-kebab-case>. Use sempre que for criar uma branch de feature, fix, chore etc. neste repositório.
user-invocable: false
---

# branch-flow

Regra completa está em [`docs/git-workflow.md`](../../../docs/git-workflow.md) §"Branches fixas" e §"Criação de branch" — leia se houver dúvida. Este skill é o passo a passo de aplicação.

## Passo a passo

1. Conferir a branch atual (`git branch --show-current`). Se já for a branch de trabalho certa, não recriar nada.
2. Atualizar a `develop` local antes de ramificar: `git fetch origin` seguido de `git checkout develop && git pull`.
3. Nunca ramificar de `main` — se o pedido do usuário sugerir isso (ex.: "cria a branch a partir da main"), avisar que o fluxo deste projeto ramifica sempre de `develop` e confirmar antes de prosseguir.
4. Nomear a branch em inglês, `<tipo>/<descricao-curta-em-kebab-case>`, com `<tipo>` alinhado aos tipos de commit convencional: `feature/`, `fix/`, `chore/`, `refactor/`, `docs/`, `test/`, `perf/`, `ci/`, `build/`.
5. Criar com `git checkout -b <tipo>/<descricao>` a partir da `develop` atualizada.

## Limite

`main`, `homolog` e `develop` são as três únicas branches fixas do projeto — nunca renomear, deletar ou sobrescrever nenhuma delas. Branch de trabalho continua ramificando sempre de `develop`.
