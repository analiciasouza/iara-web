# CI/CD

Pipeline em GitHub Actions (`.github/workflows/`). Complementa o fluxo de branches descrito em [`git-workflow.md`](git-workflow.md) — `develop` é integração, `homolog` é homologação, `main` é produção. Toda movimentação entre elas é via PR.

## Visão geral

| Workflow | Gatilho | O que faz |
|---|---|---|
| `ci.yml` | PR para `develop`, `homolog` ou `main` | Gate de qualidade: lint, testes, cobertura ≥ 90%, build do frontend |
| `release-homolog.yml` | Push na `homolog` (merge da PR `develop` → `homolog`) | Publica pre-release beta `vX.Y.Z-beta.N` |
| `release-prod.yml` | Push na `main` (merge da PR `homolog` → `main`) | Roda a bateria completa e publica release estável `vX.Y.Z` |

PR de feature na `develop` **não** gera release nenhum — beta só nasce quando o time promove a `develop` para a `homolog`.

## Gate de PR (`ci.yml`)

Três jobs paralelos e independentes; o PR só pode ser mesclado com os três verdes. O gate é o mesmo para os três alvos porque a regra de cobertura (regra 12 do `CLAUDE.md`) vale para todo código novo, independente do destino.

| Job | Passos |
|---|---|
| `backend` | `ruff check` · `makemigrations --check` (migration não pode estar faltando) · `pytest --cov-fail-under=90` contra Postgres 16 e Redis 7 reais |
| `ia` | `ruff check` · `pytest --cov --cov-fail-under=90` — sem banco e sem rede, como manda a regra 2 |
| `frontend` | `biome ci` · `tsc --noEmit` · `bun run build` · `vitest run --coverage` com mínimo de 90% — **a adicionar** quando a stack de teste for instalada em `apps/frontend` |

As versões dos serviços do CI (Postgres 16, Redis 7) espelham as nativas do ambiente de dev — é o que sustenta a decisão "sem Docker, paridade garantida por CI" do `CLAUDE.md`.

## Versionamento e releases

A versão base `X.Y.Z` vive no arquivo `VERSION` na raiz — fonte única, independente de linguagem.

- **Homologação (`homolog`)**: cada merge da PR de promoção `develop` → `homolog` publica um GitHub pre-release `vX.Y.Z-beta.N`, incrementando `N` sobre a mesma versão base. Betas são ilimitados e não exigem bump.
- **Produção (`main`)**: o merge da PR de promoção `homolog` → `main` (decisão do time) roda a bateria completa de testes como gate e publica o release estável `vX.Y.Z`. Se a tag já existe, o workflow auto-bumpa até achar uma livre — cada dígito rola de 0 a 9 (`0.4.9` → `0.5.0`, `0.9.9` → `1.0.0`) — grava o novo valor no `VERSION` e commita de volta na `main` com `[skip ci]`. Bump manual continua possível: basta editar o `VERSION` antes da promoção.

Notas de release são geradas automaticamente a partir dos PRs mesclados (`generate_release_notes`).

## Deploy

Nenhum workflow faz deploy — a infraestrutura de produção é pendência aberta (`docs/prd.md` §9). Quando existir, o job de deploy entra entre `version` e `release` nos dois workflows de release, para que a tag só seja publicada após deploy bem-sucedido.
