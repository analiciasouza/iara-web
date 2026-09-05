---
name: external-boundary
description: Isola chamada a serviço externo (LLM, push, storage) atrás da fronteira de código já definida — apps/ia, integrations/push/, storage backend do Django. Use sempre que a tarefa envolver chamar um provedor externo ou adicionar uma nova integração no backend.
user-invocable: false
---

# external-boundary

Regra completa está em [`docs/architecture/architecture-web.md`](../../../docs/architecture/architecture-web.md) §3.3 (regra 3), §8 (fronteira de IA) e §4.5 (storage) — leia se houver dúvida. Este skill é o passo a passo de aplicação.

## Passo a passo

1. Identificar se já existe fronteira para o provedor: LLM → `apps/ia`; push → `backend/integrations/push/`; arquivo → API de storage do Django (`FileField`, `.url`).
2. Se a fronteira já existe, o domínio importa **só a superfície pública** dela (ex.: `ia.generate_lesson_plan`, exceções, schemas) — nunca um submódulo interno, nunca o SDK do fornecedor direto (`from openai import OpenAI` fora de `apps/ia`).
3. Se a fronteira não existe ainda para esse provedor, criar uma nova antes de chamar o serviço externo de dentro de um domínio — não é decisão a tomar sozinho caso mude a arquitetura registrada (parar e sinalizar ao usuário).
4. `apps/ia` nunca importa Django, nunca acessa banco, nunca é chamado por HTTP — é pacote Python puro, importado em processo. Ver §8.5 da arquitetura para a lista do que ele nunca faz.
5. Arquivo nunca é montado por caminho de string à mão — sempre via `FileField`/`.url`, para permitir trocar disco local por S3 sem tocar em código.

## Checagem antes de terminar

Rodar um grep por `import openai`, `import requests` (para chamada HTTP direta a provedor) ou caminho de arquivo montado com f-string fora das pastas de fronteira — qualquer ocorrência fora de `apps/ia`, `integrations/push/` ou do storage backend é a regra violada.
