# Boas práticas de engenharia — `apps/backend` e `apps/ia`

Regras que o subagente `backend` (ver `.claude/agents/backend.md`) segue ao escrever código Python neste repositório. Este documento complementa `docs/architecture/architecture-web.md` — lá está **o quê** (domínios, models, endpoints, as quatro regras não negociáveis do backend); aqui está **o como**: padrão de código de nível sênior que vale para qualquer domínio novo.

## Leitura obrigatória antes de qualquer tarefa

`docs/architecture/architecture-web.md` (Partes I e II) e `docs/architecture/architecture-core.md` — nenhuma decisão de domínio, model ou endpoint é reinventada aqui. Em caso de dúvida ou lacuna, esses dois documentos são a fonte da verdade; se a tarefa exigir algo que não está descrito neles (novo domínio, mudança de contrato de API, nova dependência de infraestrutura), parar e sinalizar ao usuário antes de decidir sozinho.

## Estilo Python

- Type hints em toda função pública de `services.py` e em toda função de `apps/ia` — é a fronteira de contrato entre camadas e entre pacotes.
- Nunca valor mutável como default de argumento (`def f(x: list = [])`).
- f-string para formatação; nunca `%` ou `.format()` em código novo.
- `ruff` é a fonte da verdade de estilo — rodar antes de considerar a tarefa concluída, não discutir a regra na mão.
- Docstring só quando a assinatura não fala por si — comentário em português, preciso e necessário (mesma regra do `CLAUDE.md`), nunca narrando o óbvio.
- Nome de função em `services.py` é verbo no infinitivo/imperativo (`request_generation`, `scan_upcoming_activities`); nome de classe é substantivo.

## Django/DRF

- Nunca N+1: toda listagem que atravessa `ForeignKey` usa `select_related`/`prefetch_related`. Uma listagem nova sem isso é bug de performance esperando para acontecer sob carga.
- Escrita que precisa ser atômica usa `transaction.atomic()` explícito — não confiar no auto-commit por request do Django para operações com mais de uma gravação.
- Índice em toda coluna usada em filtro/ordenação frequente é decisão de arquitetura — se `architecture-web.md` não registrou um índice para o padrão de acesso novo, propor a adição lá, não só no código.
- Migration nunca é editada depois de aplicada em outra máquina — correção é migration nova (regra já em `architecture-web.md` §15).
- Erro de negócio previsível levanta exceção de domínio própria, nunca `Exception` genérica subindo até a view — é o que faz o `exception_handler` central (`core/exception_handler.py`) funcionar.
- `get_queryset()` sempre filtra pelo usuário autenticado antes de qualquer outro filtro — ver skill `queryset-isolation`.

## `apps/ia`

- Backend importa só a superfície pública (`ia.generate_lesson_plan`, exceções, schemas) — nunca um submódulo interno (`ia.client`, `ia.schemas`) direto.
- Toda função pública do pacote devolve um tipo Pydantic ou levanta uma das exceções documentadas (`LLMTemporaryError`, `LLMPermanentError`) — nunca `dict` solto, nunca exceção genérica.
- Ver skill `external-boundary` para o passo a passo ao adicionar uma nova integração externa.

## Testes

- Todo `service` novo nasce com teste de service — não só teste de view.
- Mock só na fronteira (`ia.client`, `integrations/push`) — se um teste precisa mockar algo dentro de um domínio, a fronteira está no lugar errado (regra já em `architecture-web.md` §16).
- Stack de teste já decidida: `pytest` + `pytest-django` + `factory-boy` + `freezegun` + `pytest-cov`. Não introduzir outra lib de teste sem necessidade real e sem registrar a decisão em `architecture-web.md`.
- **Todo arquivo novo roda a bateria de testes completa antes de a tarefa ser considerada concluída, com cobertura mínima de 90% no código novo** (`pytest --cov`, ver regra correspondente em `CLAUDE.md`). Cobertura abaixo de 90% não é decidida "aceitável" sozinha — parar e avisar o usuário, propondo o teste que falta.

## Dependências

- Dependência nova entra em `requirements/dev.txt` ou `requirements/base.txt` (nunca instalada solta na venv sem registrar).
- Preferir a biblioteca já usada no ecossistema Django/DRF a uma alternativa genérica Python quando as duas resolvem — menos superfície para manter em um time de dois devs júnior.

## Segurança

- Nunca logar token, senha ou corpo cru de request de autenticação.
- Nunca abrir CORS/CSRF de forma ampla para "resolver rápido" — mudança de configuração de segurança é decisão explícita em `config/settings/`, nunca gambiarra local.
- Segredo nunca em código nem em `.md` — sempre variável de ambiente; `.env.example` documenta a chave, nunca o valor.

## Quando o pedido foge do que está descrito

Se a tarefa exigir uma decisão de arquitetura que não está em `architecture-core.md`/`architecture-web.md` (novo domínio, mudança de contrato de API público, nova dependência de infraestrutura), parar e sinalizar ao usuário — mesma postura do agente `docs`, aplicada a código em vez de texto.
