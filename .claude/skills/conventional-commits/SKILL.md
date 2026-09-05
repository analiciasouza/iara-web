---
name: conventional-commits
description: Escreve mensagem de commit no padrão Conventional Commits, em inglês completo, para este repositório. Use sempre que for criar um commit git neste projeto.
user-invocable: false
---

# conventional-commits

Regra completa (tipos aceitos, formato de rodapé, exceção de idioma) está em [`docs/git-workflow.md`](../../../docs/git-workflow.md) §"Commits — Conventional Commits, em inglês completo" — leia essa seção antes de escrever a mensagem se houver qualquer dúvida. Este skill é só o passo a passo de aplicação.

## Passo a passo

1. Rodar `git diff --staged` (ou `git diff` se nada estiver staged ainda) para entender a mudança real — nunca inventar o conteúdo do commit a partir do pedido do usuário sem olhar o diff.
2. Escolher o `<type>` pelo que domina o diff (`feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`) e um `<scope>` opcional pela área tocada (ex.: `backend`, `frontend`, `ia`).
3. Escrever o título no imperativo, em inglês, curto (~72 caracteres): `<type>(<scope>): <summary>`.
4. Adicionar corpo só se o "porquê" não for óbvio pelo diff — nunca parafrasear o título.
5. Se a mudança quebrar um contrato público (raro — ver regra 4 do `CLAUDE.md`), adicionar rodapé `BREAKING CHANGE: <explicação>`.
6. Um commit por unidade lógica — se o diff misturar mudanças não relacionadas, separar em commits distintos em vez de forçar um único commit.
7. Trailers de atribuição de sessão, quando existirem para este projeto, vão por último no rodapé.

## Checagem antes de commitar

Antes do `git add`, conferir que nada sensível está sendo incluído (`.env`, chaves, `local_settings.py`, `db.sqlite3`) — ver `docs/git-workflow.md` §"Arquivos que nunca entram no commit". Encontrando algo assim, parar e avisar o usuário em vez de commitar.
