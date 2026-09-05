---
name: doc-length
description: Verifica e aplica o limite de 300 linhas por arquivo .md, com exceção para documentos de tomada de decisão (ADR). Use sempre antes de terminar de escrever ou editar um arquivo .md neste repositório.
user-invocable: false
---

# doc-length

Regra completa está em [`docs/documentation-guidelines.md`](../../../docs/documentation-guidelines.md) §"Tamanho" — leia se houver dúvida. Este skill é o passo a passo de aplicação.

## Passo a passo

1. Depois de escrever ou editar um `.md`, contar as linhas do arquivo final (`wc -l <arquivo>`).
2. Se o arquivo for um documento de tomada de decisão (ADR / registro de decisão arquitetural — decisão, contexto, alternativas descartadas), o limite de 300 linhas não se aplica; seguir sem checagem adicional.
3. Para qualquer outro `.md`, se o resultado passar de 300 linhas:
   - Parar antes de considerar a tarefa concluída.
   - Avisar o usuário explicitamente, com a contagem real e qual seção está inflando o arquivo.
   - Propor dividir o conteúdo em múltiplos arquivos com referência cruzada em vez de decidir sozinho manter tudo em um arquivo só.
4. Nunca cortar conteúdo relevante só para caber no limite sem avisar — o limite existe para forçar uma decisão consciente sobre divisão, não para justificar corte silencioso de informação.
