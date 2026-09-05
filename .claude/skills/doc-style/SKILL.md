---
name: doc-style
description: Aplica o estilo de escrita da documentação deste projeto — idioma pt-BR, tom direto, glossário de tradução fixo, sem duplicar conteúdo entre documentos. Use sempre que for escrever ou revisar texto de um arquivo .md de documentação neste repositório.
user-invocable: false
---

# doc-style

Regra completa está em [`docs/documentation-guidelines.md`](../../../docs/documentation-guidelines.md) §"Idioma", §"Não duplicar conteúdo" e §"Estilo" — leia se houver dúvida. Este skill é o passo a passo de aplicação.

## Passo a passo

1. Escrever em português (pt-BR) — nomes de arquivo, código e identificadores citados no texto continuam em inglês, sem tradução.
2. Antes de escrever um termo de domínio (professor, aluno, cronograma, plano de aula, etc.), checar o glossário fixo em `docs/architecture/architecture-web.md` §0.1 e usar a tradução já definida lá — nunca improvisar uma nova.
3. Antes de descrever algo, checar se já existe em `docs/prd.md`, `docs/architecture/architecture-core.md` ou `docs/architecture/architecture-web.md`. Se existir, linkar com referência relativa em vez de reescrever o mesmo conteúdo.
4. Preferir lista/tabela a parágrafo longo quando a informação é enumerável (passos, campos, comparação).
5. Cortar frase que só descreve o óbvio; manter só o que explica uma decisão, um porquê ou uma exceção não óbvia.
6. Título de seção nomeia o conteúdo (`## Fluxo de notificação`), não o processo de escrevê-lo (`## Explicando o fluxo`).
