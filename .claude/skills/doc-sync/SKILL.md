---
name: doc-sync
description: Mantém a documentação em sincronia com o código — atualiza o documento-fonte certo quando uma decisão muda, e sinaliza quando algo é escopo novo ainda não descrito em nenhum documento. Use sempre que a tarefa envolver documentar uma mudança de código, decisão ou funcionalidade.
user-invocable: false
---

# doc-sync

Regra completa está em [`docs/documentation-guidelines.md`](../../../docs/documentation-guidelines.md) §"Manter em sincronia com o código" e §"Onde cada coisa vive" — leia se houver dúvida. Este skill é o passo a passo de aplicação.

## Passo a passo

1. Identificar o que está sendo documentado: o quê o produto faz (`docs/prd.md`), decisão/fluxo/contrato transversal (`docs/architecture/architecture-core.md`), convenção interna do monorepo (`docs/architecture/architecture-web.md`), ou fluxo de git (`docs/git-workflow.md`).
2. Checar se a peça já está descrita em algum desses três documentos-fonte (`prd.md`, `architecture-core.md`, `architecture-web.md`).
   - Se estiver: atualizar o documento existente, não criar um novo nem duplicar em `CLAUDE.md`.
   - Se não estiver: é escopo novo — parar e sinalizar isso ao usuário antes de escrever, em vez de documentar como se já fosse decisão tomada.
3. Se a mudança de código também exigir mudança em `CLAUDE.md` (regra não negociável, comando novo, convenção nova), atualizar `CLAUDE.md` como resumo — sem repetir o conteúdo já detalhado nos documentos-fonte, só apontando para eles.
4. Ao final, indicar ao usuário quais documentos foram tocados e quais ficaram intencionalmente de fora (e por quê), para que a revisão humana saiba onde olhar.
