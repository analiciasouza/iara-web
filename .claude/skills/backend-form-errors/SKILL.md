---
name: backend-form-errors
description: Leva o erro de validação do backend (error.details) para os campos do formulário em vez de um toast genérico, e usa paginação server-side nas tabelas. Use sempre que for criar ou revisar um formulário ou tabela no apps/frontend.
user-invocable: false
---

# backend-form-errors

Regra completa está em [`docs/architecture/architecture-web.md`](../../../docs/architecture/architecture-web.md) §12.5–§12.6 e no contrato de erro do `CLAUDE.md` — leia se houver dúvida. Esta skill é o passo a passo de aplicação.

## Formulário

1. Formulário com `react-hook-form` + `zod`; o schema `zod` valida só o que é óbvio no cliente — a validação que vale é a do backend.
2. No `onError` da mutação, se `code === "VALIDATION"`, percorrer `details` e chamar `setError(campo, { message })` para cada campo; chave de `details` que não corresponde a campo do formulário vira erro geral do formulário (`root`).
3. Toast/alerta genérico só para `code` diferente de `VALIDATION` (`INTERNAL_ERROR`, `RATE_LIMITED`...), usando o `message` em pt-BR do backend.
4. `404` em recurso que o usuário acabou de abrir → tratar como "não encontrado", nunca como erro de permissão.

## Tabela

1. Tabela com `@tanstack/react-table` em modo manual (`manualPagination: true`).
2. Página vai para a querystring da requisição; a tabela consome `results` e usa `count` para o total de páginas.
3. Nunca baixar tudo e paginar no cliente.

## Checagem antes de terminar

Teste do formulário simula resposta `400` com `details` e confirma a mensagem no campo certo.
