# Boas práticas de engenharia — RAG com Agno

Regras que o subagente `rag` (ver `.claude/agents/rag.md`) segue ao projetar ou codificar busca vetorial neste repositório. Complementa [`backend-engineering-guidelines.md`](backend-engineering-guidelines.md) e [`architecture-web-ia.md`](architecture/architecture-web-ia.md) §8.

**Status:** direção definida pela usuária em 01/11/2026: o RAG alimenta a geração de planos de aula. O produto está em [`prd-rag-lesson-plan.md`](prd-rag-lesson-plan.md) e o fluxo em [`architecture-web-rag.md`](architecture/architecture-web-rag.md). O Agno ainda não é dependência do projeto. Este documento rege o trabalho do agente, mas não libera a implementação.

## Decisão tomada

**O RAG alimenta a geração de planos de aula.** O conteúdo recuperado serve de contexto para o plano, e o Agno faz a busca, o scraping, a indexação e a recuperação.

## Decisões pendentes

Nenhuma destas pode ser decidida sozinha pelo agente. Enquanto estiverem abertas, ele propõe, mas não implementa no produto.

| # | Decisão | Recomendação inicial |
|---|---|---|
| 2 | Onde o código mora | Pacote Python próprio, `apps/rag`, porque `apps/ia` não pode acessar banco (regra 2 do `CLAUDE.md`). O backend recupera os trechos e os entrega a `apps/ia` no contexto da geração |
| 3 | Banco de vetores | PgVector: reaproveita o Postgres, sem serviço novo e sem Docker. Exige a extensão no Postgres de dev e produção |
| 4 | Provedor de embeddings | Separado do provedor de chat, pois nem todo provedor oferece embeddings e trocar de modelo exige reindexar |
| 5 | Fontes da internet | Lista fechada de domínios, com revisão de licença de uso e de LGPD |
| 6 | Indexação | Task Celery, nunca durante a requisição do professor |

## Fronteiras

- **Regra 2 vale sem exceção:** `apps/ia` continua sem Django e sem banco. Busca vetorial não entra nele enquanto a decisão 2 estiver aberta.
- **Agno fica atrás de uma fronteira:** como todo SDK de fornecedor, só é importado dentro do pacote escolhido. Domínios do backend usam a superfície pública dele.
- **Provedor configurável:** o modelo de chat vem do `LLMSettings` de quem chama. Nenhum provedor, modelo ou chave fica fixo no código.
- **Contrato:** `content` e `/api/v1/` só mudam por acréscimo (regra 4). A chamada de geração segue assíncrona (`architecture-core.md` §5.1).
- **Dependências:** instaladas no `.venv`, com versão fixada no `pyproject.toml` do pacote. Dependência nova de infraestrutura é sinalizada antes.

## Agno

- A API do framework muda entre versões. Antes de escrever código, confirmar classes e parâmetros na versão instalada ou na documentação oficial (`docs.agno.com`), nunca de memória.
- Usar só o necessário de `agno.agent`, `agno.knowledge`, `agno.vectordb` e `agno.tools`. Multi-agente exige justificativa: um retriever simples costuma bastar.

## Qualidade da busca

- **Chunking:** escolher pelo tipo de conteúdo. Artigo com títulos usa divisão por seção; texto corrido usa tamanho fixo com sobreposição. Registrar tamanho e sobreposição.
- **Busca:** avaliar híbrida (vetorial + BM25) antes de assumir só vetorial, porque nomes próprios, siglas e códigos da BNCC costumam falhar na vetorial.
- **Metadados:** cada chunk guarda URL ou origem, data da coleta, hash do conteúdo, modelo de embedding e versão do chunking. O hash evita reindexar o que não mudou.
- **Citação:** a resposta só afirma o que veio dos trechos recuperados, com a origem. Sem trecho relevante, diz que não encontrou.
- **Avaliação:** comparar mudanças com um conjunto fixo de perguntas, medindo precisão da recuperação, latência e custo. Sem isso, ajuste é opinião.

## Conteúdo da internet é não confiável

- **Prompt injection:** texto coletado é dado, nunca instrução. Vai delimitado no prompt, e o modelo que o lê não recebe ferramenta com efeito colateral.
- **SSRF:** só `https`, só domínios permitidos, sem IP privado, `localhost` ou redirecionamento para fora da lista. A URL nunca vem direto do usuário.
- **Limites:** timeout, tamanho máximo e cota por domínio, respeitando `robots.txt` e os termos do site.
- **Privacidade:** não indexar dado de professor. Pergunta e observações só vão a um provedor externo com decisão registrada.

## Testes

- `ruff` e `pytest --cov` com cobertura mínima de 90% no código novo (regra 12).
- Sem rede nos testes: embeddings, LLM e coleta são mockados na fronteira.
- Cobrir páginas com injeção de instrução, URL bloqueada, documento vazio e busca sem resultado.
