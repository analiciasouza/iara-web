---
name: rag-web-ingestion
description: Coleta e indexa conteúdo da internet com segurança para RAG — lista de domínios, proteção contra SSRF e prompt injection, parsing e limites. Use sempre que a tarefa envolver scraping, API de busca web ou indexar artigos e sites.
user-invocable: false
---

# rag-web-ingestion

Regra completa está em [`docs/rag-engineering-guidelines.md`](../../../docs/rag-engineering-guidelines.md) §"Conteúdo da internet é não confiável" — leia se houver dúvida. Este skill é o passo a passo de aplicação.

## Passo a passo

1. Confirmar que a fonte está na lista de domínios aprovada (decisão 5). Sem lista aprovada, parar e pedir a decisão.
2. Escolher o coletor pela necessidade: API de busca para descobrir URLs, e extrator (como Firecrawl, Exa ou Crawl4AI) para o conteúdo. Serviço pago ou nova dependência é sinalizado antes.
3. Validar a URL: só `https`, domínio permitido, sem IP privado, e a mesma validação em cada redirecionamento.
4. Coletar com timeout, tamanho máximo e cota por domínio, respeitando `robots.txt` e os termos do site.
5. Converter para Markdown limpo, sem menu, rodapé e script, e descartar página vazia.
6. Registrar URL, data da coleta e hash do conteúdo, e pular o que não mudou.
7. Ao montar o prompt, delimitar o texto coletado como dado, sem dar ferramentas com efeito colateral ao modelo que o lê.

## Checagem antes de terminar

- Testes cobrem URL bloqueada, redirecionamento para fora da lista, página com instrução maliciosa e documento vazio.
- Nenhum teste acessa a rede.
