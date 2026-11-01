# Arquitetura web — RAG na geração de plano de aula (§8.6)

Parte de [`architecture-web.md`](architecture-web.md), que traz o escopo e a convenção de idioma. Regras de engenharia em [`rag-engineering-guidelines.md`](../rag-engineering-guidelines.md).

## 8.6 RAG com Agno

**Status:** planejado, com a implementação ainda não liberada. A direção foi definida pela usuária em 01/11/2026 (decisão 29 de `architecture-core.md`): o RAG alimenta a geração de planos de aula. Os itens marcados como pendentes dependem das decisões 2 a 6 de `rag-engineering-guidelines.md`, e os recursos do Agno ainda precisam ser confirmados na versão adotada.

O fluxo tem duas partes separadas: a indexação prepara o conteúdo antes, e a geração só consulta o que já foi indexado. Assim, o scraping não atrasa nem derruba a geração.

### 8.6.1 Responsabilidades

| Parte | Responsabilidade |
|---|---|
| Agno em `apps/rag` (pendente) | Coleta, indexação e recuperação |
| PgVector (pendente) | Guardar e buscar os trechos |
| `lesson_plans/services.py` | Orquestrar as etapas e salvar o plano |
| `apps/ia` | Montar o prompt, chamar o LLM e validar a resposta |

**O Agno não gera o plano.** A geração continua em `apps/ia`, para manter a escolha de provedor pelo painel, a validação e o controle de custo. `apps/ia` também continua sem banco (regra 2): recebe os trechos prontos de quem chama.

### 8.6.2 Indexação

Roda em task Celery, agendada pelo beat ou disparada ao adicionar uma fonte, sem participação do professor.

```mermaid
flowchart LR
    beat["Celery beat"] --> task["index_sources_task"]
    task --> src["approved domains"]
    src --> fetch["Agno: fetch pages"]
    fetch --> clean["clean to Markdown"]
    clean --> hash{"content changed?"}
    hash -->|"no"| skip(["skip"])
    hash -->|"yes"| chunk["split into chunks"]
    chunk --> emb["generate embeddings"]
    emb --> store[("PgVector")]
```

1. A task lê a lista de domínios aprovados.
2. O Agno descobre e baixa as páginas, com timeout, limite de tamanho e validação de URL.
3. O conteúdo é limpo e convertido para Markdown.
4. O hash evita reprocessar o que não mudou e gastar com embeddings.
5. O texto é dividido em trechos, respeitando as seções do artigo.
6. Cada trecho vira um vetor.
7. O trecho é salvo com URL, data da coleta, modelo de embedding e versão do chunking, além de disciplina e série quando identificáveis.

### 8.6.3 Geração do plano

O início do fluxo não muda: `POST /lesson-plans/` responde `202`, a task entra na fila e o app consulta o status (`architecture-core.md` §5.1). A mudança acontece dentro de `run_generation`:

```mermaid
sequenceDiagram
    participant W as Celery worker
    participant S as run_generation
    participant R as apps/rag
    participant V as PgVector
    participant I as apps/ia
    participant L as LLM provider
    W->>S: lesson_plan_id
    S->>R: subject, grade, topic, notes
    R->>V: hybrid search with filters
    V-->>R: ranked chunks
    R-->>S: selected chunks
    S->>I: generate_lesson_plan(context with reference_material)
    I->>L: prompt with delimited material
    L-->>I: JSON response
    I-->>S: validated GeneratedPlan
    S->>S: save plan and rag_sources
```

1. `run_generation` monta a consulta com disciplina, série, tema e observações.
2. `apps/rag` faz a busca híbrida, com filtro por disciplina e série quando houver esses dados.
3. Os trechos pouco relevantes são descartados, e os melhores seguem adiante.
4. O backend chama `ia.generate_lesson_plan` com os trechos em `reference_material`, campo opcional do contexto.
5. `apps/ia` coloca os trechos em um bloco delimitado, como material de consulta e nunca como instrução.
6. A resposta passa pela validação Pydantic e pela tentativa de reparo que já existem.
7. O backend grava o plano e as fontes usadas em `rag_sources`, e o status vai para `COMPLETED`.

### 8.6.4 Casos de falha

| Caso | Comportamento |
|---|---|
| Nenhum trecho relevante | Gera sem material de consulta |
| Falha no RAG ou no banco de vetores | Registra o erro e gera sem RAG |
| Falha do LLM | Segue o retry e o `FAILED` atuais (§4.3) |
| Falha na coleta de um site | A fonte fica para a próxima execução, sem interromper as outras |

O RAG é uma etapa opcional: sua falha nunca impede o plano. O tempo de recuperação conta dentro de `LESSON_PLAN_GENERATION_TIME_LIMIT` (padrão 120 s), então a busca precisa ter timeout próprio.

### 8.6.5 Contrato e prompt

- `content` mantém o formato atual.
- `rag_sources` entra na resposta só como acréscimo, se o app for exibir as fontes (pendente).
- O uso do RAG exige nova `prompt_version`, para comparar a qualidade com e sem ele.

### 8.6.6 Sem scraping durante a geração

O MVP consulta apenas o que já foi indexado. Coletar durante a geração deixaria o tempo e o custo variáveis, aumentaria a chance de falha e exporia o worker a conteúdo ainda não tratado. Se a base não cobrir bem os temas, uma busca sob demanda nos domínios aprovados pode ser avaliada depois.
