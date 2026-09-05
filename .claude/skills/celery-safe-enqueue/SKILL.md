---
name: celery-safe-enqueue
description: Enfileira task Celery com transaction.on_commit e separa erro temporário de erro permanente para o retry funcionar. Use sempre que for criar ou revisar um enfileiramento de task Celery no backend deste projeto.
user-invocable: false
---

# celery-safe-enqueue

Regra completa está em [`docs/architecture/architecture-web.md`](../../../docs/architecture/architecture-web.md) §3.3 (regra 4) e §4.3 (exemplo em `lesson_plans`) — leia se houver dúvida. Este skill é o passo a passo de aplicação.

## Passo a passo

1. Todo `.delay()`/`.apply_async()` que enfileira uma task a partir de uma view ou service que grava no banco fica dentro de `transaction.on_commit(lambda: minha_task.delay(...))` — nunca chamado direto no fluxo síncrono da request.
2. Sem `on_commit`, o worker pode buscar o registro antes do commit terminar e falhar de forma intermitente sob carga (some no debug, aparece em produção) — não pular essa etapa mesmo em código "só para testar".
3. `tasks.py` é só entrypoint: recebe um ID (nunca um objeto ORM inteiro, que pode estar desatualizado quando a task rodar), chama a função de `services.py` correspondente. Nenhuma regra de negócio dentro da task.
4. Separar exceção temporária (rede, timeout, 429/503 do provedor) de exceção permanente (dado inválido, config quebrada): a temporária sobe e deixa o Celery reter com `autoretry_for` + `retry_backoff`; a permanente é capturada dentro do service e vira um estado terminal (ex.: `status=FAILED`) — nunca deixar as duas caírem no mesmo tratamento, ou tudo tenta de novo à toa ou nada tenta.
5. Se a task for de notificação por varredura periódica, nunca usar `apply_async(eta=...)` por item — usar o padrão de varredura idempotente com campo tipo `notified_at`, gravado só após envio aceito (ver `architecture-web.md` §4.6).
6. Confirmar a fila certa em `CELERY_TASK_ROUTES` — tarefa de geração de LLM não compartilha fila com a de notificação, para uma não atrasar a outra.

## Checagem antes de terminar

Procurar por `.delay(` ou `.apply_async(` fora de um `transaction.on_commit`. Qualquer ocorrência é a regra 4 violada.
