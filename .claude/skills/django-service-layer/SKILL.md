---
name: django-service-layer
description: Estrutura endpoint novo com view fina, serializer e toda a regra de negócio em services.py. Use sempre que for implementar ou revisar um endpoint, ViewSet ou service no backend Django deste projeto.
user-invocable: false
---

# django-service-layer

Regra completa está em [`docs/architecture/architecture-web.md`](../../../docs/architecture/architecture-web.md) §3.2 e §3.3 (regras 1 e 2) — leia se houver dúvida. Este skill é o passo a passo de aplicação.

## Passo a passo

1. `models.py` só estrutura, invariante e `Meta` — nunca chama serviço externo nem dispara task.
2. `serializers.py` só valida entrada e formata saída — nunca contém regra de negócio nem grava no banco diretamente.
3. `views.py` só roteia, autoriza e devolve status HTTP: valida com o serializer, chama uma função de `services.py`, devolve a resposta. Nenhuma regra de negócio nem query complexa na view.
4. Toda regra de negócio, orquestração e transação vive em `services.py`. A função de service recebe e devolve objetos de domínio (model, dataclass, tipo Pydantic) — nunca `request` ou `Response`, nunca `status.HTTP_*`.
5. Serviço externo (LLM, push, storage) só é chamado atrás da fronteira já existente (`apps/ia`, `integrations/push/`, storage backend do Django) — ver skill `external-boundary` se a tarefa envolver isso.
6. Se a mesma regra precisar ser chamada por HTTP, Celery, Admin e teste, ela já está em `services.py` — não duplicar a lógica em `tasks.py` ou em `admin.py`.

## Checagem antes de terminar

A view do endpoint tem menos de ~15 linhas de corpo. Se estiver maior, alguma regra de negócio vazou da view para lá — mover para `services.py`.
