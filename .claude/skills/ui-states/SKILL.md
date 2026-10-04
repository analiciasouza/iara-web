---
name: ui-states
description: Garante que toda tela ou bloco com dado do servidor trate carregando, vazio, erro e com dados, e que toda mutação mostre progresso, sucesso e erro. Use sempre que for criar ou revisar tela, tabela, formulário ou ação que consome useQuery ou useMutation no apps/frontend.
user-invocable: false
---

# ui-states

Regra completa está em [`docs/frontend-design-guidelines.md`](../../../docs/frontend-design-guidelines.md) §4 — leia se houver dúvida. Esta skill é o passo a passo de aplicação.

## Passo a passo

1. Para cada `useQuery` da tela, renderizar explicitamente os quatro estados, nesta ordem de checagem:
   - `isPending` → *skeleton* com a forma do conteúdo final (mesma altura e colunas), nunca tela em branco;
   - `isError` → mensagem em pt-BR do erro tipado de `client.ts` e botão "Tentar novamente" chamando `refetch`;
   - sucesso com zero itens → estado vazio dizendo o que não existe e a ação para criar, se houver;
   - sucesso com itens → o frame do Figma.
2. Usar o frame do Figma para cada estado se ele existir. Se não existir, aplicar o padrão acima e listar no relatório que o estado não foi desenhado.
3. Troca de página ou filtro em tabela mantém o dado anterior visível (`placeholderData: keepPreviousData`) e indica que está atualizando — a tabela não some nem pula.
4. Para cada `useMutation`:
   - botão de envio desabilitado e com indicação de progresso enquanto `isPending`;
   - sucesso confirmado de forma visível (toast, ou modal fechado com a lista já atualizada);
   - erro de validação no campo (skill `backend-form-errors`); erro que não é de campo em alerta no formulário;
   - ação destrutiva só depois de confirmação em diálogo, com o nome do item no texto.
5. Mensagem de erro nunca expõe detalhe técnico (stack, status HTTP cru, nome de campo em inglês).
6. Estados reaproveitados em mais de uma tela (*skeleton* de tabela, estado vazio, alerta de erro) são componentes em `src/components/`, não blocos copiados.

## Checagem antes de terminar

Cada tela nova tem teste para carregando, vazio, erro e com dados, com `fetch` mockado na fronteira. Cada mutação nova tem teste do botão desabilitado durante o envio e do caminho de erro.
