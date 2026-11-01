# PRD — RAG na geração de plano de aula

Complementa [`prd.md`](prd.md) §4.1, em arquivo próprio porque o PRD está no limite de 300 linhas.

**Decisão da usuária em 01/11/2026:** o sistema consulta conteúdo de fontes da internet para alimentar a geração de planos de aula. **Status:** planejado, com a implementação ainda não liberada pelas decisões pendentes abaixo.

Fluxo técnico em [`architecture-web-rag.md`](architecture/architecture-web-rag.md) e regras de engenharia em [`rag-engineering-guidelines.md`](rag-engineering-guidelines.md).

## Por que existe

Hoje o plano depende só do conhecimento do modelo de IA. Com material de fontes selecionadas, ele passa a ter uma base verificável, o que reduz o risco de conteúdo genérico ou inventado (`prd.md` §8).

## Geração com material de consulta

**User story:** Como professor, quero que o plano gerado se baseie em fontes confiáveis, para confiar mais no conteúdo que levo para a sala.

**Fluxo:**
1. O sistema coleta e organiza conteúdo das fontes aprovadas em segundo plano, sem participação do professor.
2. O professor preenche o mesmo formulário de §4.1.
3. O sistema busca o material relacionado à disciplina, à série e ao tema.
4. A IA gera o plano usando esse material como consulta.
5. O plano chega ao professor com o mesmo acompanhamento de status e o mesmo formato de hoje.

**Critérios de aceite:**
- [ ] O professor não precisa de nenhum passo novo para gerar um plano.
- [ ] O conteúdo vem apenas de domínios aprovados pela equipe; o professor não informa URLs.
- [ ] A coleta acontece em segundo plano e nunca durante a geração.
- [ ] Sem material relevante, ou com falha na busca, o plano é gerado da forma atual, sem erro para o professor.
- [ ] Texto das fontes nunca altera as regras seguidas pela IA.
- [ ] O formato do plano não muda para o app instalado.
- [ ] Cada plano registra quais fontes foram usadas (uso interno, salvo decisão pendente 3).
- [ ] Dados do professor não entram na base de conteúdo.

## Como medir

- Taxa de aprovação dos planos com e sem RAG, usando o [feedback do professor](prd-lesson-plan-feedback.md).
- Parcela dos planos que encontraram material relevante.
- Diferença de latência e custo por plano.

## Decisões pendentes

| # | Decisão | Quem decide |
|---|---|---|
| 1 | Lista de domínios aprovados, com licença de uso de cada um | Time + orientador |
| 2 | Decisões técnicas 2 a 6 de `rag-engineering-guidelines.md` | Time |
| 3 | Mostrar ou não as fontes ao professor no app | Time |
| 4 | Frequência de atualização do conteúdo | Time |

## Riscos

| Risco | Impacto | Mitigação |
|---|---|---|
| Base cobrir poucos temas | RAG agrega pouco ao plano | Medir a cobertura e ampliar as fontes aprovadas |
| Conteúdo sem licença de uso | Problema legal | Lista fechada, revisada antes da coleta |
| Página com instrução maliciosa | Plano alterado por terceiros | Fontes aprovadas e material tratado como dado |
| Escopo novo consumir o prazo do TCC | Atraso na entrega | Implementar por último; se o prazo apertar, o RAG sai sem afetar a geração atual |

## Fora do MVP

- Scraping ou busca na internet durante a geração.
- URLs, arquivos ou materiais próprios enviados pelo professor.
- Tela no painel para gerenciar fontes: o escopo continua em sete telas (`prd.md` §5).
- Treino de modelo com o conteúdo coletado.
