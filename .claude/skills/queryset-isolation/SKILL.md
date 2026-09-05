---
name: queryset-isolation
description: Filtra get_queryset() pelo usuário autenticado para que recurso de outro professor devolva 404, nunca 403. Use sempre que for implementar ou revisar um endpoint que lê ou escreve um recurso pertencente a um usuário neste projeto.
user-invocable: false
---

# queryset-isolation

Regra completa está em [`docs/architecture/architecture-web.md`](../../../docs/architecture/architecture-web.md) §6.3 — leia se houver dúvida. Este skill é o passo a passo de aplicação.

## Passo a passo

1. Em todo `ViewSet` que expõe um recurso pertencente a um usuário (plano de aula, aula, atividade, dispositivo de push), sobrescrever `get_queryset()` filtrando pelo usuário autenticado antes de qualquer outro filtro:

   ```python
   def get_queryset(self):
       return LessonPlan.objects.filter(teacher=self.request.user)
   ```

2. Nunca depender só de uma `permission_class` para bloquear acesso a recurso de outro professor — a defesa real é o queryset não incluir o objeto, não uma checagem posterior.
3. O resultado disso é automático e correto: `{id}` de um recurso de outro professor não está no queryset, então o DRF devolve `404` sozinho — nunca implementar um `403` manual para esse caso (403 confirma que o ID existe e vaza informação por enumeração).
4. Em endpoint de admin que lista entre professores/instituições (ex.: `/teachers/`, `/reports/summary/`), a regra muda — confirmar em `architecture-web.md` §6.1 quem tem acesso antes de aplicar o mesmo filtro por `self.request.user`, que não se aplica a esses casos.

## Checagem antes de terminar

Toda `ViewSet` nova que expõe recurso de usuário tem `get_queryset()` sobrescrito. Se o teste de isolamento entre professores (ver `architecture-web.md` §16) não existir para o endpoint novo, adicionar um.
