---
name: rag-pipeline
description: Projeta e implementa pipeline RAG com Agno — fronteira do pacote, chunking, embeddings, banco de vetores, recuperação e avaliação. Use sempre que a tarefa envolver busca vetorial ou base de conhecimento neste repositório.
user-invocable: false
---

# rag-pipeline

Regra completa está em [`docs/rag-engineering-guidelines.md`](../../../docs/rag-engineering-guidelines.md) — leia antes de propor solução. Este skill é o passo a passo de aplicação.

## Passo a passo

1. Conferir as "Decisões pendentes" do documento. Se a tarefa depende de uma aberta, propor com prós e contras e parar, sem implementar no produto.
2. Confirmar se a peça existe em `docs/prd.md` e na arquitetura. Se não existir, sinalizar como escopo novo.
3. Confirmar a API do Agno na versão instalada ou em `docs.agno.com`, citando a versão usada.
4. Definir o desenho: origem do dado, chunking, modelo de embedding, banco de vetores, tipo de busca e metadados de cada chunk.
5. Manter o Agno atrás da fronteira do pacote e receber a configuração de quem chama. `apps/ia` nunca acessa banco.
6. Fazer a indexação em task Celery, enfileirada com `transaction.on_commit` quando vier do backend.
7. Criar o conjunto fixo de perguntas e medir precisão da recuperação, latência e custo.

## Checagem antes de terminar

- `grep -rn "agno" apps --include=*.py`: nenhuma ocorrência fora da fronteira definida.
- Sem provedor, modelo ou chave fixos no código.
- `ruff` e `pytest --cov` rodados, sem rede, com cobertura mínima de 90% no código novo.
