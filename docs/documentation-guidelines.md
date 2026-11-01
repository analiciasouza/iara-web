# Guia de documentação

Regras que o subagente `docs` (ver `.claude/agents/docs.md`) segue para escrever e manter a documentação deste repositório. Este documento é a fonte da verdade — mudanças de convenção de documentação são feitas aqui, não hardcoded no agente ou nas skills.

## Onde cada coisa vive

| Documento | Conteúdo |
|---|---|
| `docs/prd.md` | O quê o produto entrega, critérios de aceite, escopo do MVP. `docs/prd-lesson-plan-feedback.md` e `docs/prd-rag-lesson-plan.md` complementam §4.1 |
| `docs/architecture/architecture-core.md` | Peças do sistema, fluxos, contratos transversais, decisões e pendências |
| `docs/architecture/architecture-web.md` | Interior do monorepo: models, endpoints, camadas, convenções de código. Índice dos arquivos `architecture-web-*.md`, que mantêm a numeração de seções (§) do documento único |
| `docs/git-workflow.md` | Fluxo de branches, commits e PR |
| `CLAUDE.md` | Resumo operacional do dia a dia — nunca repete o conteúdo dos documentos acima, só aponta para eles |

Documento novo de produto/arquitetura nasce dentro de `docs/` (ou `docs/architecture/`), nunca solto na raiz — exceção apenas para o `README.md` de uma pasta específica, que documenta só aquela pasta.

## Idioma

Toda documentação de projeto é em português (pt-BR) — nomes de arquivo, pastas, código e identificadores continuam em inglês (ver `CLAUDE.md`, "Convenção de idioma"). Comentário de código também é pt-BR, mas fica junto do código sendo escrito, fora do escopo deste agente.

## Tamanho

Todo arquivo `.md` tem no máximo 300 linhas, com exceção de documentos de tomada de decisão (ex.: ADR, registro de decisão arquitetural), que podem ultrapassar por natureza — decisão, contexto e alternativas descartadas nem sempre cabem em 300 linhas.

Fora dessa exceção, se for necessário ultrapassar 300 linhas, parar e avisar o usuário antes de continuar — não decidir sozinho. Preferir dividir o conteúdo em múltiplos arquivos com referência cruzada a estourar o limite.

## Não duplicar conteúdo

Cada fato vive em um único documento; os demais linkam/referenciam em vez de copiar (o próprio `CLAUDE.md` é o exemplo disso — ele resume e aponta, não repete). Achando conteúdo já descrito em outro lugar, referenciar com link relativo em vez de colar de novo.

## Manter em sincronia com o código

Quando uma mudança de código implica mudança de decisão (arquitetura, contrato de API, fluxo), o doc correspondente é atualizado junto — nunca fica para depois. Se a funcionalidade sendo documentada não está descrita em nenhum dos três documentos-fonte (`prd.md`, `architecture-core.md`, `architecture-web.md`), é escopo novo: parar e sinalizar ao usuário antes de documentar como se já fosse decisão tomada.

## Estilo

- Tom direto, sem enchimento; preferir listas e tabelas a parágrafo longo quando a informação é enumerável.
- Explicar o "porquê" quando não é óbvio; não narrar o óbvio.
- Seguir o glossário de tradução fixo em `architecture-web.md` §0.1 — não improvisar tradução de termo já glossarizado (ex.: professor → `teacher`, cronograma → `schedule`).
- Título de seção descreve o conteúdo, não o processo de escrevê-lo.
