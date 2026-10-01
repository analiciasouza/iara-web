# Arquitetura — `professores-ia-web`

**Monorepo:** backend Django, módulo de IA e painel administrativo React.

| | |
|---|---|
| **Versão** | 2.0 |
| **Data** | 25 de agosto de 2026 |
| **Status** | Proposta para validação |

---

## 0. Escopo

Este documento descreve **o interior deste monorepo**: os três `apps/`, suas fronteiras, models, endpoints, camadas e convenções.

**O aplicativo mobile está em repositório próprio** e não é descrito aqui. Ele consome a mesma API. O único elo entre os dois é o schema OpenAPI publicado pelo backend.

### 0.1 Convenção de idioma

| O quê | Idioma |
|---|---|
| Pastas, apps, models, campos, funções, endpoints, componentes, branches | **Inglês** |
| Rótulos de diagrama | **Inglês** |
| Documentação e comentários | **Português** |
| **Texto exibido ao usuário** — labels de `TextChoices`, mensagens de erro da API, textos de tela | **Português** |

Identificador em inglês é o padrão do ecossistema — Django, DRF, React e as bibliotecas usadas são todas em inglês, e código bilíngue (`plano.created_at`) é pior que qualquer um dos dois puros. O que o usuário lê continua em português.

**Glossário do domínio** — tradução fixa, não se negocia por arquivo:

| Domínio | Código |
|---|---|
| Professor | `teacher` |
| Instituição | `institution` |
| Vínculo | `membership` |
| Plano de aula | `lesson_plan` / `LessonPlan` |
| Aula | `lesson` / `Lesson` |
| Atividade | `activity` / `Activity` |
| Cronograma | `schedule` |
| Bem-estar | `wellbeing` |
| Módulo de bem-estar | `wellbeing_module` / `WellbeingModule` |
| Dispositivo de push | `push_device` / `PushDevice` |

---

## 1. Estrutura do monorepo

```
professores-ia-web/
├── apps/
│   ├── backend/              # Django 5 + DRF  — a API e os workers
│   ├── ia/                   # pacote Python puro — fronteira com o LLM
│   └── frontend/             # React 19 + TanStack — painel administrativo
├── docs/
│   └── architecture/
├── .github/workflows/
├── CLAUDE.md
└── README.md
```

### 1.1 O que cada `app` é — e o que não é

| `app` | É | Não é |
|---|---|---|
| `backend` | Projeto Django. Roda como três processos: `web`, `worker`, `beat` | — |
| `ia` | **Pacote Python puro**, importado pelo backend. Sem Django, sem HTTP, sem processo próprio | **Não é um serviço.** Não sobe, não escuta porta, não tem deploy |
| `frontend` | SPA React consumindo `/api/v1/`. Build estático | **Não é um segundo backend** (ver §12.1) |

```mermaid
flowchart LR
    fe["apps/frontend<br/><i>React SPA</i>"] -->|"HTTPS · JSON · JWT"| be["apps/backend<br/><i>Django + DRF</i>"]
    mob["mobile app<br/><i>separate repo</i>"] -->|"HTTPS · JSON · JWT"| be
    be -->|"in-process import"| ia["apps/ia<br/><i>pure Python package</i>"]
    ia -->|"HTTPS"| llm["LLM provider"]
    be --> db[("PostgreSQL")]
    be --> rds[("Redis")]

    classDef p fill:#ecfdf5,stroke:#059669,color:#064e3b
    classDef c fill:#eef2ff,stroke:#4f46e5,color:#312e81
    classDef x fill:#fff4e6,stroke:#d97706,color:#7c2d12
    class be,ia p
    class fe,mob c
    class llm x
```

**A seta `backend → ia` é um `import`, não uma chamada de rede.** Isso é deliberado: o módulo dá a fronteira de código — trocar de provedor de LLM é contido, o teste mocka em um ponto só — sem pagar rede, deploy e observabilidade de um segundo serviço.

Se um dia precisar virar serviço, a fronteira já está no lugar certo. Hoje, não precisa.

---

## Mapa do documento

O documento foi dividido por tamanho (limite de 300 linhas por `.md`). A numeração das seções não mudou: para achar uma referência `architecture-web.md §N`, use a tabela abaixo.

| Seções | Parte | Arquivo |
|---|---|---|
| §0–§1 | Escopo, convenção de idioma e estrutura do monorepo | este arquivo |
| §2–§3 | Backend — estrutura e camadas | [`architecture-web-backend-structure.md`](architecture-web-backend-structure.md) |
| §4.1–§4.3 | Backend — modelo de dados, `accounts`, `lesson_plans` | [`architecture-web-backend-domains-core.md`](architecture-web-backend-domains-core.md) |
| §4.4–§4.7 | Backend — `schedule`, `wellbeing`, `notifications`, `reports` | [`architecture-web-backend-domains-support.md`](architecture-web-backend-domains-support.md) |
| §5–§7 | Backend — `core/`, API (superfície, convenções, permissões, throttle) e configuração | [`architecture-web-backend-api.md`](architecture-web-backend-api.md) |
| §8 | `apps/ia` | [`architecture-web-ia.md`](architecture-web-ia.md) |
| §9–§12 | `apps/frontend` | [`architecture-web-frontend.md`](architecture-web-frontend.md) |
| §13–§18 | Monorepo — ambiente local, CI, migrations, testes, checklist e pendências | [`architecture-web-monorepo.md`](architecture-web-monorepo.md) |
