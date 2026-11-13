# Arquitetura Core

**Sistema:** plataforma para professores gerarem planos de aula com IA, acompanharem cronograma semanal e acessarem conteúdo de bem-estar.

| | |
|---|---|
| **Versão** | 3.0 |
| **Data** | 25 de agosto de 2026 |
| **Time** | 2 desenvolvedores júnior |
| **Prazo** | 3 meses |
| **Status** | Proposta para validação |

---

## 0. Escopo deste documento

Este é o documento **core**: descreve as peças que compõem o sistema, o que cada uma é responsável por, e **como se conectam**. Ele não desce ao detalhe interno de nenhuma.

| Este documento responde | Não responde — vai para os documentos de repositório |
|---|---|
| Quais processos existem e por quê | Modelagem completa de cada domínio |
| Que protocolo, formato e autenticação ligam cada par | Estrutura interna de pastas e arquivos |
| Quais fluxos atravessam mais de uma peça | Regras de negócio, validações campo a campo |
| Contratos transversais que todos precisam respeitar | Telas, navegação, componentes |
| Stack de cada camada e o motivo da escolha | Prompts, tuning e avaliação de qualidade do LLM |

**Documentos derivados:** `architecture-web.md` (monorepo `professores-ia-web`) e `architecture-mobile.md` (repositório `professor-ia-mobile`).

### 0.1 Convenção de idioma

| O quê | Idioma |
|---|---|
| Pastas, apps, models, campos, funções, endpoints, componentes | **Inglês** |
| Rótulos de diagrama | **Inglês** |
| Documentação e comentários | **Português** |
| **Texto exibido ao usuário** — labels, mensagens de erro da API, textos de tela | **Português** |

### 0.2 Premissas globais

1. **Não usamos Docker.** Desenvolvimento é nativo em localhost.
2. **A infraestrutura de produção é desconhecida.** O projeto é desenvolvido localhost-first e a infra permanece **pendência aberta até o fim do desenvolvimento** (§9). Toda escolha aqui é avaliada também por "quanto custa se a infra vier menor do que o esperado".
3. **A entrega é um MVP de TCC.** Não há base de usuários nem dado de produção durante o desenvolvimento.

---

## 1. Contexto e restrições

### 1.1 Escopo do sistema

Dois clientes distintos consumindo **uma única API backend**:

- **App mobile (professor):** geração de planos de aula com IA, cronograma semanal com aulas e atividades, módulos de bem-estar, notificações de atividades próximas.
- **Painel web (administração):** cadastro de professores, gestão de conteúdo de bem-estar, relatórios básicos.

### 1.2 Restrições com peso arquitetural

| Restrição | Implicação arquitetural |
|---|---|
| **Projeto de TCC — entrega é um MVP** | Sem dado de produção, o custo de errar modelagem cai; o de errar contrato de API não. Funcionalidade não demonstrada na banca é candidata a corte |
| Time de 2 pessoas júnior | Stacks maduras com caminho batido; complexidade operacional é custo direto |
| 3 meses de prazo | Não há espaço para curva de aprendizado em tecnologia nova |
| Experiência prévia em Python/Django/DRF | Competência do time é input de arquitetura, não detalhe |
| Cliente mobile instalado | Contrato de API não pode quebrar; a versão no celular não é controlável |
| Dependência de LLM externo | I/O longo, falível, com custo por chamada e provedor ainda indefinido |
| **Sem Docker** | Dependências de sistema instaladas nativamente; paridade dev/prod não é garantida por imagem |
| **Infra de produção desconhecida** | Preferir componentes que rodem em qualquer lugar; manter plano B por dependência |

### 1.3 Viés declarado

A recomendação de Django não é neutra em relação ao histórico do time. É feita **conscientemente**, porque domínio prévio da stack é uma restrição legítima neste contexto. Onde uma alternativa seria tecnicamente superior, isso está registrado em §4.

---

## 2. Visão de contexto

```mermaid
flowchart TB
    teacher["Teacher<br/><i>end user, installed app</i>"]
    admin["Administrator<br/><i>internal staff</i>"]

    subgraph sys["Professores IA platform"]
        core["API + Workers<br/><i>domain, data and business rules</i>"]
    end

    llm["LLM provider<br/><i>external · cost per token · high latency</i>"]
    push["Expo Push Service<br/><i>external · wraps FCM and APNs</i>"]
    obj["Object Storage<br/><i>external · wellbeing media</i>"]

    teacher -->|"mobile app · HTTPS/JSON · JWT"| core
    admin -->|"React panel · HTTPS/JSON · JWT"| core
    core -->|"plan generation · HTTPS · async"| llm
    core -->|"send push · HTTPS"| push
    core -->|"media upload · SDK"| obj
    push -.->|"device notification"| teacher
    obj -.->|"direct media download"| teacher

    classDef ext fill:#fff4e6,stroke:#d97706,color:#7c2d12
    classDef user fill:#eef2ff,stroke:#4f46e5,color:#312e81
    classDef sysbox fill:#ecfdf5,stroke:#059669,color:#064e3b
    class llm,push,obj ext
    class teacher,admin user
    class core sysbox
```

**Leitura:** o sistema tem três dependências externas, e as três são pontos de falha fora do nosso controle. Cada uma precisa de fronteira explícita no código (§6) e de comportamento definido em caso de indisponibilidade (§3.3).

---

## 3. Visão de peças

### 3.1 Estilo arquitetural

**Monolito modular com processamento assíncrono.**

Não há justificativa para microsserviços, service mesh ou serviço separado de IA neste estágio. O backend é **um único artefato de código**, executado como **três processos** com responsabilidades distintas. A integração com o LLM é um **pacote Python importado em processo**, não um serviço.

> Três processos não são três serviços. É o mesmo código, com pontos de entrada diferentes. Eles compartilham models, services e configuração, e sobem juntos no deploy.

### 3.2 Diagrama de peças

```mermaid
flowchart TB
    subgraph cli["Clients"]
        mob["Mobile app<br/>Expo + React Native + TS"]
        web["Admin panel<br/>React 19 + TanStack + Vite"]
    end

    subgraph app["Backend — one codebase, three processes"]
        wproc["<b>web</b><br/>Django 5 + DRF<br/>serves /api/v1/"]
        wrk["<b>worker</b><br/>Celery<br/>long and failure-prone tasks"]
        beat["<b>beat</b><br/>Celery Beat<br/>periodic trigger"]
        ia["<b>apps/ia</b><br/><i>imported package, not a service</i>"]
    end

    subgraph state["State"]
        pg[("PostgreSQL 16<br/><i>source of truth</i>")]
        rds[("Redis 7<br/><i>queue broker</i>")]
        obj[("Object Storage<br/><i>media</i>")]
    end

    subgraph ext["External"]
        llm["LLM API<br/><i>OpenAI-compatible</i>"]
        expo["Expo Push"]
        smtp["Email provider<br/><i>SMTP</i>"]
    end

    mob -->|"HTTPS/JSON · JWT"| wproc
    web -->|"HTTPS/JSON · JWT · CORS"| wproc

    wproc -->|"SQL"| pg
    wproc -->|"enqueue task"| rds
    wproc -->|"upload"| obj

    rds -->|"consume"| wrk
    beat -->|"schedule task"| rds

    wrk -->|"SQL"| pg
    beat -->|"SQL · scan"| pg

    wrk -->|"import"| ia
    ia -->|"HTTPS"| llm
    wrk -->|"HTTPS"| expo
    wrk -->|"SMTP · TLS"| smtp

    mob -.->|"direct download"| obj

    classDef proc fill:#ecfdf5,stroke:#059669,color:#064e3b
    classDef store fill:#eff6ff,stroke:#2563eb,color:#1e3a8a
    classDef extn fill:#fff4e6,stroke:#d97706,color:#7c2d12
    classDef clic fill:#eef2ff,stroke:#4f46e5,color:#312e81
    class wproc,wrk,beat,ia proc
    class pg,rds,obj store
    class llm,expo,smtp extn
    class mob,web clic
```

### 3.3 Matriz de conexões

Cada linha é uma fronteira que precisa de tratamento de erro explícito.

| # | Origem | Destino | Protocolo / formato | Autenticação | Modo | Se o destino cair |
|---|---|---|---|---|---|---|
| 1 | Mobile | `web` | HTTPS · JSON · REST `/api/v1/` | JWT Bearer | Síncrono | App exibe estado offline; cronograma em cache continua legível |
| 2 | Painel React | `web` | HTTPS · JSON · REST `/api/v1/` | JWT Bearer | Síncrono | Indisponibilidade aceita — usuários internos. **Requer CORS** |
| 3 | `web` | PostgreSQL | TCP · SQL | Usuário/senha | Síncrono | **Falha total.** Sem degradação possível |
| 4 | `web` | Redis | TCP · protocolo Celery | Senha (obrigatória em prod) | Fire-and-forget | Geração falha no `POST`; devolver `503`, **não** `202` mentiroso |
| 5 | `beat` | Redis | TCP | Senha | Fire-and-forget | Notificações param. Recuperável: a varredura é idempotente |
| 6 | Redis | `worker` | TCP · consumo | Senha | Assíncrono | Tarefas acumulam; processam quando o worker voltar |
| 7 | `worker` | `apps/ia` | **Import Python** | — | Síncrono | Não se aplica — é o mesmo processo |
| 8 | `apps/ia` | LLM API | HTTPS · JSON | API key | Síncrono com retry | Retry com backoff; após N tentativas, plano vai para `FAILED` |
| 9 | `worker` | Expo Push | HTTPS · JSON | Token Expo | Síncrono com retry | Notificação perdida; `notified_at` só grava após sucesso |
| 10 | `web` / `worker` | Object Storage | HTTPS · SDK S3 | Chave de acesso | Síncrono | Upload falha; leitura de conteúdo publicado não é afetada |
| 11 | Mobile | Object Storage | HTTPS · GET | Público ou URL assinada | Síncrono | Mídia não carrega; resto do app funciona |
| 12 | `worker` | Provedor de e-mail | SMTP · TLS | Usuário/senha SMTP | Síncrono com retry | E-mail de senha atrasa. Rede e resposta 4xx tentam de novo; recusa permanente (5xx) vai para o log |

**Regra derivada da linha 4:** `202 Accepted` só pode ser devolvido depois que o enfileiramento foi confirmado. Devolver `202` e perder a tarefa é o pior resultado possível — o cliente fica em polling eterno.

### 3.4 Topologia de repositórios

**Dois repositórios.** O primeiro é um monorepo com três `apps/`.

```
professores-ia-web/            # repositório 1 — monorepo
├── apps/
│   ├── backend/               #   Django 5 + DRF · processos web, worker, beat
│   ├── ia/                    #   pacote Python puro · fronteira com o LLM
│   └── frontend/              #   React 19 + TanStack · painel administrativo
├── docs/architecture/
└── .github/workflows/

professor-ia-mobile/           # repositório 2
└── src/                       #   app Expo
```

```mermaid
flowchart TB
    subgraph r1["repo · professores-ia-web"]
        be["apps/backend<br/>Django + DRF"]
        ia["apps/ia<br/><i>Python package</i>"]
        fe["apps/frontend<br/>React + TanStack"]
        dc["docs/"]
        be -->|"pip install -e"| ia
    end
    subgraph r2["repo · professor-ia-mobile"]
        mb["Expo app<br/>React Native + TS"]
    end
    sch{{"OpenAPI schema<br/><i>generated by drf-spectacular</i>"}}

    be --> sch
    sch -->|"generated types"| fe
    sch -->|"generated types"| mb

    classDef p fill:#ecfdf5,stroke:#059669,color:#064e3b
    classDef c fill:#eef2ff,stroke:#4f46e5,color:#312e81
    classDef s fill:#fff4e6,stroke:#d97706,color:#7c2d12
    class be,ia p
    class fe,mb c
    class sch s
```

**Por que `apps/ia` é um pacote e não um serviço.** A separação de código dá o que interessa — troca de provedor contida, teste sem rede, CI próprio de segundos. Um serviço separado adicionaria rede, autenticação entre serviços, um segundo runtime para pedir à infraestrutura e um segundo deploy. O ganho seria zero: o processamento longo **já** está fora do ciclo de request, no `worker`.

Se um dia precisar virar serviço, a fronteira já está no lugar certo.

**Consequência dos dois repositórios:** com o mobile fora do monorepo, **o schema OpenAPI é o único elo entre backend e app**. Não há pasta compartilhada, não há import cruzado, não há refactor que atravesse os dois lados.

| Item | Como fica |
|---|---|
| Contrato de API | O congelamento da semana 3–4 (§10.2) deixa de ser boa prática e vira **necessidade estrutural** |
| Tipos TypeScript | **Gerados** do schema em cada front e commitados. Nunca escritos à mão |
| Breaking change | Não há como detectar por compilação. Só o versionamento `/api/v1/` (§7.4) protege |
| Documentação | Centralizada em `professores-ia-web/docs/`. O repo mobile carrega um `README` apontando para cá |

### 3.5 Processos

| Processo | Responsabilidade | Escala | Estado próprio |
|---|---|---|---|
| `web` | Atende HTTP dos dois clientes | Horizontal, sem estado | Nenhum |
| `worker` | Geração de plano via LLM, envio de push | Horizontal | Nenhum — estado no Postgres |
| `beat` | Dispara varredura periódica | **Instância única** — duas duplicam disparos | Arquivo de schedule local |
| `postgres` | Persistência, fonte da verdade | Vertical | Todo o estado do sistema |
| `redis` | Broker de fila | Vertical | Efêmero por design |

> **Restrição operacional:** `beat` não escala. Se a infra futura usar autoscaling, `beat` fica fora dele. Registrar agora evita um bug de notificação duplicada difícil de diagnosticar.

---

## 4. Stack — decisões e debate

### 4.1 Resumo

| Camada | Escolha | Status |
|---|---|---|
| Backend | Django 5.x + Django REST Framework | Fechado |
| Banco | PostgreSQL 16 | Fechado |
| Fila / broker | Celery + Redis 7 + Celery Beat | Fechado, com plano B (§4.4) |
| Módulo de IA | Pacote Python em `apps/ia`, cliente OpenAI-compatível | Fechado |
| Provedor de LLM | Qwen (gratuito) *ou* OpenAI | **Pendente — custo de adiar ≈ zero** (§4.5) |
| Painel web | React 19 + TanStack Start/Router + Vite + Tailwind v4 | Fechado (§4.7) |
| Mobile | Expo SDK 57 + Expo Router + NativeWind | Fechado (§4.6) |
| Distribuição do mobile | APK direto + Expo Go · **sem loja** | Fechado (§4.6) |
| Estado nos dois fronts | TanStack Query · sem Redux | Fechado |
| Lint e formato nos fronts | Biome | Fechado |
| Gerenciador de pacotes JS | bun | Fechado |
| Autenticação | `djangorestframework-simplejwt` | Fechado |
| CORS | `django-cors-headers` | Fechado |
| Storage de mídia | `django-storages` · local em dev, S3-compatível em prod | Abstração fechada, provedor pendente |
| Push | Expo Push Notifications | Fechado |
| Configuração | `django-environ` + `.env` | Fechado |
| Processos em dev | `honcho` + `Procfile.dev` | Fechado |
| Docs de API | `drf-spectacular` (OpenAPI 3) | Fechado |
| Testes backend | `pytest` + `pytest-django` + `factory-boy` + `freezegun` | Fechado |
| Observabilidade | Sentry (free tier) + logging estruturado | Fechado (§4.10) |
| CI | GitHub Actions | Fechado |
| Empacotamento | **Nenhum.** Sem Docker | Fechado |

### 4.2 Backend — Django + DRF

**O que ganha:** ORM com migrations confiáveis, autenticação e permissões prontas, Django Admin como ferramenta interna gratuita, integração madura com Celery, e um caminho documentado para cada problema deste escopo.

**O que paga:** Django é síncrono por natureza, e há uma chamada de I/O longa no fluxo (LLM).

**Por que isso não muda a decisão:** a resposta correta para I/O longo é worker assíncrono, não framework assíncrono. Tirar a chamada do ciclo de request resolve de forma mais completa do que `async/await` resolveria — porque também resolve retry, timeout e observabilidade.

**Contraponto considerado — `django-ninja`:** objetivamente mais agradável de escrever (menos boilerplate, Pydantic, OpenAPI nativo, views async). **Mas** o argumento decisivo dele — views assíncronas — perde força justamente porque o I/O longo já saiu do processo web. Sobra "menos boilerplate", que não paga curva de aprendizado em 3 meses com time júnior.

**Sobre FastAPI:** entregaria o projeto sem admin, sem auth pronta, sem migrations integradas e sem ORM — tudo a ser montado por dois júniores. O benefício principal é irrelevante nesta arquitetura.

### 4.3 Banco de dados — PostgreSQL 16

**Uma instância, um banco, sem banco secundário.** Dados relacionais para professor, plano, aula, atividade e módulo de bem-estar; `JSONB` para a resposta bruta do LLM e para o conteúdo estruturado do plano.

**Anti-recomendação explícita:** não introduzir MongoDB sob o argumento de que "plano de aula é semiestruturado". O sistema precisa de `JOIN` e de integridade referencial. `JSONB` cobre a parte flexível sem abrir mão disso — e é um banco a menos para pedir à infra.

### 4.4 Fila — Celery + Redis, com plano B explícito

**Por que fila é obrigatória** (não é preferência de estilo):

1. **Timeout.** Geração leva de 10s a 60s+. Gunicorn corta em 30s por padrão, proxy reverso corta em 60s, e rede móvel corta antes de ambos.
2. **Esgotamento de workers.** Um worker web bloqueado 40s aguardando o LLM é um worker que não atende ninguém. Com 4 workers e 5 professores gerando plano ao mesmo tempo, o app inteiro trava — inclusive telas sem relação com IA.
3. **Ausência de retry.** API de LLM retorna `429` e `503` com regularidade. Sem fila, não há retry com backoff, e o professor perde a requisição.

**A alternativa real — fila no próprio PostgreSQL** (`procrastinate`, `django-tasks`, `django-q2`): uma dependência de infra a menos para pedir a quem ainda não sabemos o que vai liberar, e enfileiramento na mesma transação, o que é mais simples e mais correto.

**Decisão: Celery + Redis.** Motivos, em ordem de peso:

1. Redis não é caro de conseguir — ~10 MB de RAM ociosos, um `apt install`, e praticamente toda plataforma gerenciada oferece.
2. Para dois júniores, volume de documentação e respostas prontas é vantagem concreta de cronograma.
3. Celery Beat resolve o agendamento periódico sem componente adicional.

**Plano B registrado:** se a infra não permitir Redis, migrar para fila no Postgres custa **cerca de um dia**, desde que `tasks.py` apenas chame `services.py`, sem regra de negócio dentro da task. **Essa é a razão real de a regra existir.**

**Configuração:** schedule estático em arquivo (`CELERY_BEAT_SCHEDULE`), **não** `django-celery-beat` com schedule no banco. O schedule é fixo e conhecido; guardá-lo no banco só adiciona uma tabela e um estado a mais para dessincronizar.

### 4.5 Provedor de LLM — Qwen ou OpenAI

**Decisão adiada — e isso está correto**, porque existe uma escolha arquitetural que zera o custo de adiar.

**A escolha arquitetural:** ambos os candidatos expõem **API compatível com o padrão OpenAI** (`/v1/chat/completions`). Qwen é servido nesse formato pelo DashScope, por OpenRouter e por Ollama local. Portanto o cliente em `apps/ia` fala **um único protocolo**, e provedor, modelo e endpoint são **configuração**, não código:

```bash
LLM_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4o-mini
# ou
LLM_BASE_URL=https://dashscope-intl.aliyuncs.com/compatible-mode/v1
LLM_MODEL=qwen-plus
```

| Critério | Qwen (gratuito / open) | OpenAI |
|---|---|---|
| Custo direto | Zero ou muito baixo | Por token — precisa de cartão e orçamento |
| Qualidade em português pedagógico | Boa, mas exige validação prática | Referência de mercado |
| Saída estruturada garantida | Varia por modelo e provedor | Suporte nativo e confiável |
| Estabilidade / SLA | Menor em tiers gratuitos | Alta |
| Rate limit gratuito | Restritivo — pode travar demonstração | Previsível, atrelado ao gasto |
| Self-hosted (Ollama) | Exige GPU — **conflita com infra desconhecida** | Não se aplica |

**Recomendações:**

1. **Não planejar Qwen self-hosted.** Assumir GPU disponível é a aposta mais arriscada do projeto. Se for Qwen, via API hospedada.
2. **Validação de schema é obrigatória independentemente do provedor.** Pydantic em `apps/ia`, com uma tentativa de reparo antes de virar `FAILED`.
3. **Bake-off de 1 dia na semana 5–6**, com 10 prompts reais e os dois provedores lado a lado.
4. **Capturar metadados de geração desde o primeiro dia** (§7.7). Sem `model_used` e contagem de tokens, o bake-off não tem base de comparação.

**Consequência arquitetural: nenhuma.** A decisão pode ficar aberta até a semana 10.

**Configuração em tempo de execução (decisão 27).** Além das variáveis `LLM_*`, o administrador cadastra provedores pelo painel (tela "Modelo de IA") e escolhe qual fica ativo. A troca vale na próxima geração, sem editar `.env` nem reiniciar o worker. A chave de API de cada provedor fica **no banco, criptografada com Fernet**. A chave de criptografia `AI_ENCRYPTION_KEY` é a única coisa no `.env`. Se ela se perder, as chaves salvas são cadastradas de novo, e nenhum outro dado é afetado. Alternativa descartada: guardar a chave em texto puro, porque um dump do banco vazaria todas. `apps/ia` continua puro: recebe um `ia.LLMSettings` de quem chama. Detalhes em `architecture-web.md` §4.8 e §8.3.

### 4.6 Mobile — Expo

**Interpretação do requisito "nativo":** se significa *app compilado, instalável, com push notification* — Expo atende integralmente. Se significa *Kotlin + Swift em dois codebases* — está fora de escopo para este time e prazo.

**Expo vs Flutter:** Flutter é tecnicamente melhor em vários aspectos, **mas** Dart não aparece em nenhum outro lugar do projeto. Com Expo + React, o time trabalha com TypeScript no mobile e no painel: um modelo mental, tipos gerados do mesmo schema, uma única curva.

**Stack em uso:** Expo SDK 57, Expo Router com `typedRoutes`, NativeWind 4 + Tailwind, Biome, bun.

**Distribuição — sem loja de aplicativos.**

| Canal | Custo | Uso |
|---|---|---|
| **APK direto (Android)** | Zero | Entrega final e banca |
| **Expo Go** | Zero | Desenvolvimento e demonstração |
| TestFlight / App Store / Play Store | US$ 99/ano + US$ 25 | **Fora de escopo** |

Publicar em loja exige conta de desenvolvedor paga, política de privacidade publicada e processo de revisão com prazo próprio. **Nada disso é resolvido pela infraestrutura da universidade** — são eixos diferentes: a instituição fornece servidor, domínio e TLS; a distribuição do mobile depende de contas comerciais junto à Apple e ao Google.

**Risco a monitorar:** a fila do EAS Build no plano gratuito pode levar horas em horário de pico. Fazer o primeiro build de verdade na semana 2, mesmo com o app vazio.

### 4.7 Painel web — SPA React (decidido)

**Decisão: front-end separado em React, consumindo a mesma `/api/v1/`.**

Escolha do time, tomada com o trade-off na mesa: parte do objetivo do trabalho é construir e demonstrar um front-end React desacoplado do back-end Django.

**Custo assumido:** o Django Admin entregaria o mesmo escopo funcional em dias. A SPA custa **3 a 4 semanas de um cronograma de 12**. Esse custo está aceito e **precisa aparecer no planejamento desde a semana 1**. Ele sai do tempo do mobile, que é onde mora o risco real (§10.1).

**Stack em uso:** React 19, TanStack Start sobre Vite 8, TanStack Router (file-based), Tailwind CSS v4, Biome, bun. Porta de dev **3000**.

**A adicionar:** `@tanstack/react-query` (estado de servidor), `@tanstack/react-table` (tabelas), `react-hook-form` + `zod` (formulários), `openapi-typescript` (tipos).

**Duas regras que protegem o cronograma:**

1. **Não construir componentes do zero.** A stack não traz biblioteca de componentes pronta. Usar primitivos acessíveis prontos (padrão Radix / shadcn, estilizados com Tailwind) em vez de escrever modal e dropdown à mão — acessibilidade de modal e menu é onde mais se perde tempo sem perceber.
2. **Escopo travado em 3 telas.** Nenhuma tela nova sem tirar outra.

**Consequência técnica de ter dois origins:** `django-cors-headers` obrigatório, origens configuradas por ambiente, nunca `*`.

**Django Admin continua habilitado** como ferramenta interna de correção de dados. Custo zero, não é entregável.

**Alerta específico desta stack:** TanStack Start inclui um servidor (Nitro) e *server functions*. **Não usar.** Toda regra e todo acesso a dado vivem no Django — senão passam a existir duas fontes de verdade, duas camadas de autorização, e o mobile deixa de enxergar metade da lógica.

### 4.8 Storage de mídia — abstração fechada, provedor pendente

- **Fechado agora:** todo acesso a arquivo passa pela API de storage do Django (`STORAGES`, `FileField`, `.url`). **Nenhum caminho de arquivo montado à mão em lugar nenhum.**
- **Dev:** `FileSystemStorage` em `media/`, fora do controle de versão.
- **Produção:** backend S3-compatível via `django-storages`, definido junto com a infra.

Com a abstração respeitada, trocar de backend é mudar uma chave em `settings`. O que **não** é reversível é código que assume caminho local.

**Nota pragmática:** Cloudflare R2 tem tier gratuito de 10 GB e independe da infra institucional.

### 4.9 Autenticação e push

**Auth:** `djangorestframework-simplejwt` com refresh rotativo (§7.6).

**E-mail:** backend SMTP do Django, configurado por variável de ambiente (§11.7). Serve só ao convite do professor e à recuperação de senha (§5.3).

**Push:** Expo Push Notifications. Gratuito, abstrai FCM e APNs, e evita configuração de certificado Apple no meio do prazo. O cliente fica isolado em `backend/integrations/push/`.

### 4.10 Observabilidade

Sem Docker e sem infra definida, quando algo quebrar em produção não haverá logs centralizados por padrão.

| Item | Escolha | Custo |
|---|---|---|
| Erros e stack traces | Sentry, tier gratuito | 30 minutos |
| Logs | `logging` estruturado, com `lesson_plan_id` / `task_id` nas mensagens | Convenção |
| Health check | `GET /api/v1/health/` verificando Postgres e Redis | Meia hora |
| Métrica de geração | Já coberta pelos metadados em `LessonPlan` (§7.7) | Zero |

Sentry cobre os três processos com a mesma configuração e é a diferença entre "o app deu erro" e "sabemos qual erro". Melhor retorno por hora investida do projeto.

### 4.11 O que **não** entra neste estágio

| Item | Avaliação |
|---|---|
| **Docker / Docker Compose** | Removido por decisão de projeto. Paridade dev/prod passa a ser responsabilidade de documentação, disciplina e CI |
| **Serviço separado para IA** | `apps/ia` é pacote importado. Separar em serviço adiciona rede, deploy e observabilidade sem benefício — o processamento longo já está fora do request |
| **Server functions no frontend** | Ver §4.7. Fragmentaria o backend |
| **Cache de aplicação** | Redis estará disponível, mas só adicionar cache mediante métrica de lentidão real |
| **WebSocket / Django Channels** | Polling resolve com fração da complexidade (§5.1) |
| **Google Calendar** | Escopo próprio: consentimento, refresh token e sincronização bidirecional. **Preparação de custo zero:** manter `external_event_id` nulável em `Activity` |
| **Microsserviços / Kubernetes** | Três processos e dois componentes de estado |
| **GraphQL** | Curva de aprendizado sem resolver problema existente |

---

## 5. Fluxos que atravessam peças

### 5.1 Geração de plano de aula com IA

```mermaid
sequenceDiagram
    autonumber
    participant M as Mobile app
    participant P as Browser
    participant W as web (DRF)
    participant DB as PostgreSQL
    participant R as Redis
    participant K as worker (Celery)
    participant IA as apps/ia
    participant L as LLM API

    M->>W: POST /api/v1/lesson-plans/
    W->>DB: create LessonPlan (status=PENDING)
    Note over W,DB: enqueue only after COMMIT<br/>transaction.on_commit
    W->>R: enqueue generate_lesson_plan_task
    alt enqueue confirmed
        W-->>M: 202 Accepted { id, status: PENDING }
    else Redis unavailable
        W-->>M: 503 Service Unavailable
    end

    R->>K: deliver task
    K->>DB: status = PROCESSING

    loop poll every 3s while PENDING or PROCESSING
        M->>W: GET /api/v1/lesson-plans/{id}/
        W->>DB: read status
        W-->>M: 200 { current status }
    end

    K->>IA: generate_lesson_plan(context)
    IA->>L: chat/completions
    alt valid response
        L-->>IA: JSON
        IA-->>K: GeneratedPlan
        K->>DB: status=COMPLETED, content, metadata
    else temporary error 429 / 503
        L-->>IA: error
        IA-->>K: LLMTemporaryError
        K->>K: retry with backoff, up to 3x
    else permanent failure or invalid schema
        IA-->>K: LLMPermanentError
        K->>DB: status=FAILED, error_message
    end

    M->>W: GET /api/v1/lesson-plans/{id}/
    W-->>M: 200 { status: COMPLETED, content }
```

**Máquina de estados:**

```mermaid
stateDiagram-v2
    [*] --> PENDING: POST accepted and task enqueued
    PENDING --> PROCESSING: worker picked up the task
    PROCESSING --> COMPLETED: valid and validated response
    PROCESSING --> PROCESSING: retry on temporary error
    PROCESSING --> FAILED: permanent failure or invalid schema
    FAILED --> PENDING: teacher requests a retry
    COMPLETED --> [*]

    note right of FAILED
        error_message is always filled.
        The client needs something
        to show the teacher.
    end note
```

**Contrato:**

```http
POST /api/v1/lesson-plans/
→ 202 Accepted
  { "id": "<uuid>", "status": "PENDING" }

GET /api/v1/lesson-plans/{id}/
→ 200 OK
  { "id": "<uuid>", "status": "PROCESSING" }
  { "id": "<uuid>", "status": "COMPLETED", "content": { ... } }
  { "id": "<uuid>", "status": "FAILED", "error_message": "..." }
```

**Decisão explícita — não usar WebSocket aqui.** Django Channels adicionaria ASGI, camada de canais, serialização e uma classe inteira de bugs de timing para resolver um problema que polling resolve com muito menos complexidade. O ganho de UX é marginal em um fluxo que o usuário já sabe que demora.

**Ponto crítico de cronograma:** o contrato assíncrono é *estruturalmente diferente* do síncrono. Começar síncrono "para simplificar" e migrar depois implica mudar API, app mobile e modelo de dados ao mesmo tempo. **Fazer no início do projeto.**

**Controle de custo:** throttling do DRF no `POST` de geração — por professor, por dia. Sem isso, um bug de retry no cliente pode consumir orçamento de LLM inteiro em uma tarde.

### 5.2 Notificação de atividade próxima

```mermaid
sequenceDiagram
    autonumber
    participant B as beat
    participant R as Redis
    participant K as worker
    participant DB as PostgreSQL
    participant E as Expo Push
    participant M as Device

    Note over B: crontab every 5 minutes
    B->>R: enqueue scan_upcoming_activities
    R->>K: deliver task
    K->>DB: SELECT activities with<br/>remind_at <= now < starts_at<br/>AND notified_at IS NULL<br/>AND is_done = false
    DB-->>K: activity list

    loop for each activity
        K->>DB: load active PushDevices for the teacher
        K->>E: POST notification
        alt accepted
            E-->>K: ok
            K->>DB: notified_at = now
            E->>M: display notification
        else invalid token
            E-->>K: DeviceNotRegistered
            K->>DB: mark device inactive
        else temporary failure
            E-->>K: error
            Note over K,DB: notified_at NOT written —<br/>next scan retries
        end
    end
```

**Anti-padrão a evitar:** agendar uma task por atividade via `apply_async(eta=...)`. Tasks com ETA longo se perdem em restart do broker, e cancelar ou reagendar quando o professor edita a atividade exige bookkeeping manual de `task_id` que dessincroniza rapidamente.

**Propriedades do padrão adotado:**

- **Idempotente** — `notified_at` impede envio duplicado.
- **Sobrevive a restart** — o estado está no PostgreSQL, não no broker.
- **Edição é trivial** — alterar a data ou a antecedência recalcula `remind_at` e zera `notified_at`; não há nada a cancelar.
- **Auditável** — dá para consultar o que foi enviado e quando.
- **Autorrecupera** — se o worker ficou fora do ar por 20 minutos, a varredura seguinte encontra o que ficou para trás.

**Índice obrigatório** sobre `(remind_at, notified_at)` em `Activity`. Sem ele, a varredura faz full scan a cada 5 minutos.

### 5.3 Autenticação

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant W as web
    participant DB as PostgreSQL

    C->>W: POST /api/v1/auth/token/ (email, password)
    W->>DB: validate credentials
    W-->>C: { access (30min), refresh (14d) }
    Note over C: mobile stores in SecureStore<br/>panel stores in localStorage

    C->>W: GET /api/v1/... + Bearer access
    W-->>C: 200 OK

    Note over C,W: access expired
    C->>W: request with expired access
    W-->>C: 401 Unauthorized
    C->>C: hold new calls, enqueue them
    C->>W: POST /api/v1/auth/token/refresh/
    W->>DB: validate refresh, blacklist old one
    W-->>C: new { access, refresh }
    C->>W: replay queued requests
    W-->>C: 200 OK

    Note over C,W: refresh expired or revoked
    W-->>C: 401 — back to login
```

**Fila de refresh é obrigatória nos dois clientes.** Com `ROTATE_REFRESH_TOKENS` ativo, 401 concorrentes disparam refreshes concorrentes, o primeiro invalida os outros e o usuário é deslogado sem motivo aparente.

**Registro de dispositivo para push** acontece após o primeiro login: `POST /api/v1/notifications/devices/` com o Expo push token. A resposta traz o `id` do dispositivo, que o app guarda para chamar `DELETE /api/v1/notifications/devices/{id}/` no logout. O push do lembrete de atividade leva `data: {"activity_id": "<uuid>"}`, que o app usa para abrir a atividade ao tocar na notificação.

#### Definição e recuperação de senha

O mesmo fluxo atende dois casos: o **convite** do professor recém-criado, que nasce sem senha utilizável, e a **recuperação** pedida em "Esqueceu a senha?". Os dois terminam na página web "Definir senha" do backend (`/password/new/`), que abre em qualquer cliente de e-mail. Decisão da usuária em 25/10/2026: o link `iara://` anterior não ficava clicável no Gmail. O `POST /api/v1/auth/password/reset/confirm/` continua no contrato para o app.

```mermaid
sequenceDiagram
    autonumber
    participant A as Admin panel
    participant M as Mobile app
    participant W as web
    participant R as Redis
    participant K as worker
    participant E as Email provider

    alt invite
        A->>W: POST /api/v1/teachers/ (email, name)
        W->>W: create user with unusable password
    else recovery
        M->>W: POST /api/v1/auth/password/reset/ (email)
        W-->>M: 204 — same answer whether the account exists or not
    end
    W->>R: on_commit → send_password_email_task
    R->>K: consume
    K->>K: build uid + token
    K->>E: SMTP — link https://<api>/password/new/?uid=…&token=…
    P->>W: GET /password/new/ — form, or "invalid link" page
    P->>W: POST /password/new/ (CSRF, new_password, confirm_password)
    W->>W: check token, password policy
    W->>W: set password, blacklist open refresh tokens
    W-->>P: "Senha definida" — teacher logs in on the app
```

**Token sem tabela.** É o `default_token_generator` do Django: assinado com a `SECRET_KEY` e calculado sobre o hash da senha e o último login. Vale por `PASSWORD_RESET_TIMEOUT` (72 horas) e deixa de valer assim que a senha muda, o que torna o link de uso único sem guardar nada no banco.

**A resposta do pedido não revela se o e-mail tem conta.** Sempre `204`, com throttle por IP. Reenviar é pedir de novo; cada pedido gera um link novo, e todos morrem quando a senha é definida.

**Professor que perdeu o convite** usa "Esqueceu a senha?": o fluxo é o mesmo e aceita conta sem senha utilizável.

### 5.4 Publicação e consumo de mídia

```mermaid
sequenceDiagram
    autonumber
    participant A as Admin panel
    participant W as web
    participant S as Object Storage
    participant DB as PostgreSQL
    participant M as Mobile app

    A->>W: upload module file
    W->>S: write via django-storages
    S-->>W: object key
    W->>DB: save WellbeingModule with reference

    M->>W: GET /api/v1/wellbeing/modules/
    W->>DB: read published modules
    W-->>M: list with media URLs
    M->>S: direct GET
    S-->>M: file
    Note over M,S: the web process is never<br/>in the download path
```

**Consequência de projeto:** o backend nunca faz proxy de arquivo. Isso mantém o processo `web` livre e é o que permite servir vídeo sem escalar a aplicação.

---

## 6. Fronteiras internas

### 6.1 Camadas do backend

```mermaid
flowchart TD
    subgraph entry["Entry points"]
        v["views.py + serializers.py<br/><i>HTTP</i>"]
        t["tasks.py<br/><i>Celery</i>"]
        a["admin.py<br/><i>Django Admin</i>"]
    end

    s["<b>services.py</b><br/>all business logic"]
    m["models.py<br/>structure and invariants"]

    subgraph bnd["External boundaries"]
        ia["apps/ia"]
        push["integrations/push"]
        st["storage backend"]
    end

    v --> s
    t --> s
    a --> s
    s --> m
    s --> ia
    s --> push
    s --> st

    v -.->|"forbidden"| ia
    t -.->|"forbidden: no logic in tasks"| m

    linkStyle 7,8 stroke:#dc2626,stroke-width:2px,stroke-dasharray:4
    classDef svc fill:#ecfdf5,stroke:#059669,color:#064e3b
    classDef bd fill:#fff4e6,stroke:#d97706,color:#7c2d12
    class s svc
    class ia,push,st bd
```

**Regra 1 — Views finas, lógica em `services.py`.** É isso que permite a mesma lógica ser invocada pela view HTTP, pela task Celery, pelo Admin e pelo teste sem duplicação — **e é o que torna o plano B de §4.4 viável em um dia.**

**Regra 2 — Serviços externos só atrás de fronteira.** LLM em `apps/ia`, push em `integrations/push/`. Nenhum domínio importa SDK de fornecedor. Isso é o que torna a troca Qwen ↔ OpenAI configuração e o que torna o teste viável sem rede.

**Regra 3 — `transaction.on_commit` para todo enfileiramento.** Sem ele, o worker pode buscar o registro antes do commit e falhar com "não encontrado". É o bug mais comum de Django + Celery.

### 6.2 Dependências entre domínios

```mermaid
flowchart LR
    acc["accounts<br/><i>User, Institution, Membership</i>"]
    pln["lesson_plans<br/><i>LessonPlan</i>"]
    sch["schedule<br/><i>Lesson, Activity</i>"]
    ntf["notifications<br/><i>PushDevice</i>"]
    wbg["wellbeing<br/><i>modules, media</i>"]
    rep["reports"]
    aip["ai_providers<br/><i>AIProvider</i>"]
    core["core<br/><i>BaseModel, errors, pagination</i>"]
    ia["apps/ia"]
    push["integrations/push"]

    pln --> acc
    sch --> acc
    sch --> pln
    ntf --> acc
    ntf --> sch
    wbg --> acc
    rep --> acc
    rep --> pln
    pln --> aip

    acc --> core
    pln --> core
    sch --> core
    ntf --> core
    wbg --> core
    rep --> core
    aip --> core

    pln --> ia
    aip --> ia
    ntf --> push

    classDef inf fill:#eff6ff,stroke:#2563eb,color:#1e3a8a
    class core,ia,push inf
```

- `core`, `apps/ia` e `integrations/push` **nunca** importam de um domínio.
- Sem ciclos. Código compartilhado desce para `core`.
- `notifications` conhece `schedule`, não o contrário.

---

## 7. Contratos transversais

Decisões que todas as peças precisam respeitar. Estão aqui porque **quebram compatibilidade se divergirem**. Ordenadas por grau de irreversibilidade.

### 7.1 `AUTH_USER_MODEL` customizado — antes da primeira migration

```python
# accounts/models.py
class User(AbstractBaseUser, PermissionsMixin):
    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    email = models.EmailField(unique=True)
    name = models.CharField(max_length=150)
    role = models.CharField(max_length=20, choices=Role.choices)

    USERNAME_FIELD = "email"

# config/settings/base.py
AUTH_USER_MODEL = "accounts.User"
```

Custo hoje: 10 minutos. Custo depois de existirem dados: migração de dados em produção.

**Login por e-mail, sem `username`.** Professor não tem username natural, e pedir um cria fricção de cadastro.

### 7.2 Papéis como campo, não como models separados

```python
class Role(models.TextChoices):
    TEACHER = "TEACHER", "Professor"       # valor em inglês, label em português
    ADMIN = "ADMIN", "Administrador"
```

**Não** criar models `Teacher` e `Administrator` com FK para `User`. Isso duplica autenticação, permissões e queries, e força `JOIN` em todo lugar sem ganho.

### 7.3 UUID como chave primária

ID sequencial exposto em app mobile vaza volume de negócio (`/lesson-plans/1847/` informa quantos planos existem) e facilita enumeração.

**Custo:** locality de índice ligeiramente pior — irrelevante nesta escala.

### 7.4 Versionamento de API — `/api/v1/` desde o primeiro endpoint

É aqui que mobile difere fundamentalmente de web: **a versão do app instalada no celular do professor não é controlável**. Se um usuário não atualizar por 4 meses, o contrato antigo precisa continuar funcionando. Com dois repositórios, este é **o único mecanismo de proteção contra breaking change** — não há compilador vendo os dois lados.

```
/api/v1/lesson-plans/
/api/v1/schedule/lessons/
/api/v1/wellbeing/modules/
/api/v1/notifications/devices/
```

### 7.5 Fuso horário — UTC no banco, conversão na borda

```python
USE_TZ = True
TIME_ZONE = "America/Maceio"   # apenas para renderização
```

Todo datetime persistido em UTC; conversão apenas na apresentação, e em **um único módulo** por cliente. Notificação agendada é precisamente onde bug de timezone se manifesta — e se manifesta na apresentação, não no teste. Testar com `freezegun`.

### 7.6 Autenticação — JWT com refresh rotativo

```python
SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=30),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=14),
    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,
}
```

**Por que não `TokenAuthentication` do DRF:** o token não expira nunca. Inaceitável em app mobile, onde o dispositivo pode ser perdido, roubado ou vendido sem que haja revogação.

**Trade-off aceito:** JWT tem estado de revogação mais complexo que sessão. Mitigado pela blacklist.

### 7.7 Metadados de geração de IA — capturar desde o início

Em `LessonPlan`, persistir:

| Campo | Uso |
|---|---|
| `model_used` | Qual modelo gerou — **essencial para o bake-off de §4.5** |
| `prompt_version` | Correlacionar qualidade com mudança de prompt |
| `raw_response` (JSONB) | Debug de saída malformada |
| `input_tokens` / `output_tokens` | Controle de custo |
| `estimated_cost` | Justificativa financeira |
| `status` | Estado da máquina de geração |
| `error_message` | Diagnóstico de falha |
| `generated_at` | Latência real |

Sem isso não dá para responder "por que este plano saiu ruim", nem comparar Qwen com OpenAI, nem estimar custo. É barato agora e **impossível reconstruir depois**.

**Feedback do professor (decisão 29, substitui a 28).** Cada geração é uma versão dentro do mesmo plano (`LessonPlanGeneration`), com os mesmos metadados acima, o prompt enviado (`prompt_sent`) e a resposta do professor: aprovar, gerar de novo ou detalhar. Assim cada feedback fica ligado ao conteúdo e ao prompt que o receberam, sem criar outro plano. Produto em [`prd-lesson-plan-feedback.md`](../prd-lesson-plan-feedback.md).

### 7.8 Cronograma — instâncias materializadas, não regra de recorrência

**A armadilha silenciosa do projeto.** É tentador modelar "toda terça às 14h" como uma `RRULE` e calcular ocorrências em tempo de execução. **Não fazer.**

O sistema precisa notificar cada ocorrência individualmente (exige `notified_at` por ocorrência), permitir editar ou cancelar **uma** aula sem afetar as demais, e marcar atividade individual como concluída. Todos esses requisitos exigem uma linha no banco por ocorrência.

Se recorrência for necessária, implementar via task que **materializa** as próximas N semanas — nunca calculando sob demanda.

### 7.9 Contrato de erro e paginação

Chaves em inglês; mensagem em português, porque é ela que chega ao usuário.

```json
{
  "error": {
    "code": "VALIDATION",
    "message": "Dados inválidos.",
    "details": { "title": ["Campo obrigatório."] }
  }
}
```

| `code` | HTTP |
|---|---|
| `VALIDATION` | 400 |
| `UNAUTHENTICATED` | 401 |
| `FORBIDDEN` | 403 |
| `NOT_FOUND` | 404 |
| `RATE_LIMITED` | 429 |
| `INTERNAL_ERROR` | 500 |

**Recurso de outro professor devolve 404, não 403.** 403 confirma que o ID existe e vaza informação por enumeração.

Paginação configurada globalmente em `REST_FRAMEWORK`. Se cada endpoint inventar seu formato, os dois clientes tratarão erro de maneira divergente — e isso só será descoberto tarde.

### 7.10 Mapa de domínio

```mermaid
erDiagram
    USER ||--o{ MEMBERSHIP : ""
    INSTITUTION ||--o{ MEMBERSHIP : ""
    USER ||--o{ LESSON_PLAN : ""
    USER ||--o{ LESSON : ""
    USER ||--o{ ACTIVITY : ""
    USER ||--o{ PUSH_DEVICE : ""
    LESSON_PLAN |o--o{ LESSON : ""
    LESSON ||--o{ ACTIVITY : ""
    WELLBEING_CATEGORY ||--o{ WELLBEING_MODULE : ""
    WELLBEING_MODULE ||--o{ WELLBEING_MEDIA : ""
```

---

## 8. Ambiente de desenvolvimento — localhost, sem Docker

### 8.1 Topologia local

```mermaid
flowchart LR
    subgraph machine["developer machine"]
        subgraph native["native services"]
            pg[("postgresql@16<br/>:5432")]
            rd[("redis<br/>:6379")]
            fs[("./media<br/>FileSystemStorage")]
        end
        subgraph procs["honcho -f Procfile.dev"]
            web["runserver :8000"]
            wrk["celery worker"]
            bt["celery beat"]
        end
        subgraph clients["clients"]
            expo["expo start :8081"]
            vite["vite dev :3000"]
        end
    end
    llm["LLM API<br/><i>internet</i>"]

    web --> pg
    web --> rd
    web --> fs
    rd --> wrk
    bt --> rd
    wrk --> pg
    wrk --> llm
    expo -->|"http://LAN-IP:8000"| web
    vite -->|"CORS"| web
```

### 8.2 Dependências de sistema

```bash
# macOS
brew install postgresql@16 redis
brew services start postgresql@16 redis

# Linux (Debian/Ubuntu)
sudo apt install postgresql-16 redis-server
sudo systemctl enable --now postgresql redis-server
```

Ambos os desenvolvedores devem rodar a **mesma versão maior** de Postgres. Sem Docker, essa é a única garantia de paridade — precisa ser combinada, não presumida.

### 8.3 Processos

```
# apps/backend/Procfile.dev
web:    python manage.py runserver 0.0.0.0:8000
worker: celery -A config worker -l info -Q llm,default
beat:   celery -A config beat -l info
```

```bash
cd apps/backend && honcho -f Procfile.dev start   # terminal 1
cd apps/frontend && bun run dev                   # terminal 2
```

> **Atenção sem Docker:** o `worker` **não** recarrega código automaticamente. Depois de alterar uma task, um service ou qualquer coisa em `apps/ia`, é preciso reiniciar o worker. Este é o erro número um de quem sai de Docker Compose — o código muda, o comportamento não, e se perde meia hora.

### 8.4 Configuração

`.env` por app, carregado com `django-environ` no backend. Nunca versionado; `.env.example` versionado com todas as chaves e valores fictícios.

```bash
DEBUG=True
SECRET_KEY=dev-only
DATABASE_URL=postgres://app:app@localhost:5432/app
REDIS_URL=redis://localhost:6379/0
LLM_BASE_URL=https://api.openai.com/v1
LLM_API_KEY=
LLM_MODEL=gpt-4o-mini
```

`settings/` dividido em `base.py`, `dev.py`, `prod.py`. `prod.py` fica incompleto até a infra ser definida — aceitável desde que a lista de §9.2 exista.

### 8.5 CI

Sem Docker, o CI é o que substitui a paridade de ambiente entre as máquinas.

| Job | Roda |
|---|---|
| `backend` | `ruff` · `migrate` em banco limpo · `pytest` |
| `ia` | `ruff` · `pytest` — sem Django, sem banco, sem rede |
| `frontend` | `biome ci` · `tsc --noEmit` · build |
| `mobile` (outro repo) | `biome ci` · `tsc --noEmit` |

---

## 9. Infraestrutura — pendência aberta

**Status: indefinida até o fim do desenvolvimento.**

**Fluxo acordado:** desenvolvimento inteiro em localhost → apresentações parciais em localhost → a universidade libera a infraestrutura no fim → deploy do backend e do painel web.

**Limite disso:** a infraestrutura da universidade resolve backend, banco e painel. **Não resolve o mobile** — distribuição de app é outro eixo, coberto por §4.6.

### 9.1 Como a indefinição é gerenciada

| Princípio | Aplicação |
|---|---|
| Nada no código assume um provedor | Storage via `STORAGES`, banco via `DATABASE_URL`, LLM via `LLM_BASE_URL` |
| Toda dependência tem plano B escrito | Redis → fila no Postgres (§4.4); S3 → Cloudflare R2 (§4.8) |
| Configuração vem de variável de ambiente | Sem valor de produção hardcoded |
| Nenhum arquivo é lido por caminho local | Regra rígida de §4.8 |

Enquanto essas quatro regras forem respeitadas, **a definição de infra não bloqueia nenhuma linha de código.**

### 9.2 Requisitos mínimos a apresentar à TI

| Requisito | Mínimo | Observação |
|---|---|---|
| Runtime Python 3.12+ | 1 vCPU / 1 GB | Precisa rodar **três processos**, não um |
| PostgreSQL 16 | 1 GB de disco inicial | Com backup automático — inegociável |
| Redis 7 | 128 MB | Ou plano B de §4.4 |
| Object storage S3-compatível | 10 GB inicial | Ou R2 externo |
| Servir arquivos estáticos | — | Build do frontend |
| Saída HTTPS para a internet | — | Obrigatório para LLM e Expo Push. **Firewall restritivo quebra o produto** |
| Domínio + certificado TLS | 1 subdomínio | — |
| Gestão de segredos | Variáveis de ambiente | Não precisa de cofre dedicado neste porte |

### 9.3 Perguntas a levar para a decisão de infra

- [ ] VPS com acesso root, PaaS gerenciado, ou servidor institucional com processo de solicitação?
- [ ] Há restrição de saída para internet? Endereços externos precisam de liberação prévia?
- [ ] Existe política de backup do banco, ou o backup é nossa responsabilidade?
- [ ] Quem opera o servidor depois da entrega do TCC?
- [ ] Há orçamento para serviços pagos (API de LLM, storage), ou tudo precisa caber em tiers gratuitos?

> A última pergunta é a que mais impacta o produto: ela decide, sozinha, boa parte de §4.5.

### 9.4 Riscos de não ter Docker

| Risco | Mitigação |
|---|---|
| Divergência de versão entre as máquinas | Versões fixadas neste documento; `requirements/*.txt` e lockfiles travados |
| "Na minha máquina funciona" | CI em ambiente limpo — é o substituto real do Docker aqui |
| Deploy manual e não reproduzível | Escrever `deploy.md` assim que a infra for conhecida |
| Instalar Postgres/Redis em servidor sem root | Listado como requisito em §9.2 |

---

## 10. Riscos e estratégia de execução

### 10.1 O risco não está no backend

**O backend será entregue.** O time domina a stack, o escopo é conhecido e o caminho é batido.

**O risco está nos clientes** — em especial no mobile, onde o time tem menos experiência e onde se concentra o trabalho de UI, estado, navegação, build e distribuição.

### 10.2 Mitigação: congelar o contrato da API cedo

**Semana 3–4:** publicar o schema OpenAPI via `drf-spectacular` e congelar. A partir daí, o mobile trabalha contra **mock** enquanto o backend finaliza a implementação.

**Com dois repositórios, isso deixa de ser opcional.** O schema é o único elo entre eles; não há compilador que pegue divergência. Congelar o contrato e gerar os tipos a partir dele é o que substitui a segurança que um monorepo daria de graça.

### 10.3 Riscos mapeados

| Risco | Probabilidade | Mitigação |
|---|---|---|
| Tipos de API escritos à mão divergirem do backend | **Alta** | Geração via `openapi-typescript` nos dois fronts; nunca editar o arquivo gerado |
| LLM retorna JSON malformado | Alta | Validação Pydantic em `apps/ia`, tentativa de reparo, retry, `FAILED` explícito |
| Qualidade do Qwen insuficiente em português | Média | Bake-off na semana 5–6; troca custa duas variáveis de ambiente |
| Custo de API de LLM acima do previsto | Média | Metadados de token desde o início (§7.7); throttling por professor |
| **Escopo do painel consumir o tempo do mobile** | **Alta** | Escopo travado em 3 telas; componentes prontos em vez de próprios |
| **Dois devs, três frentes** | **Alta** | Ambos no backend até congelar o contrato; depois um em cada cliente |
| Push não funcionar até tarde | Alta | Development build em aparelho físico na semana 5 |
| Bug de timezone em notificação | Alta se negligenciado | §7.5 desde o início; testes com `freezegun` |
| Conteúdo de bem-estar não ficar pronto | Média | §11.10 — definir responsável na semana 1 |
| Infra liberada tarde e menor que o esperado | **Alta** | §9; planos B escritos; reservar a semana 11 para deploy |
| Fila do EAS atrasar a entrega | Média | Primeiro build na semana 2 |

---

## 11. Decisões pendentes

### 11.1 ~~Painel web: Django Admin ou SPA React?~~ — **RESOLVIDA**

**SPA em React + Vite.** Ver §4.7.

### 11.2 ~~Professor pertence a uma instituição?~~ — **RESOLVIDA**

**Sim, com vínculo múltiplo.** Um professor de rede trabalha em mais de uma escola, e a identidade precisa ser a pessoa — não uma cópia por instituição.

```python
class Institution(BaseModel):
    name = models.CharField(max_length=200)

class Membership(BaseModel):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="memberships")
    institution = models.ForeignKey(Institution, on_delete=models.PROTECT)
    is_active = models.BooleanField(default=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "institution"], name="uniq_membership"),
        ]
```

**Duas regras que fazem o modelo funcionar:**

1. **Nunca duplicar o professor.** A conta é única por e-mail. Criar o vínculo usa `get_or_create` pelo e-mail normalizado.
2. **O plano de aula pertence ao professor, não à instituição.** É produção intelectual dele e o acompanha se trocar de escola. Relatório institucional exibe número agregado, nunca conteúdo.

**Through model explícito, não `ManyToManyField` puro** — porque `is_active` e `created_at` são necessários desde já.

**Escopo MVP:**

| Entra na v1 | Documentado, não implementado |
|---|---|
| `Institution` e `Membership` | `Lesson.institution` |
| Admin global enxerga tudo | Scoping de permissão por instituição |
| Admin cria professor e vínculo pelo painel; o professor recebe o convite por e-mail (§5.3) | Reenvio do convite pelo painel |
| Plano pertence ao professor | Papel por vínculo |

**Custo:** ~2 horas. A estrutura entra completa, o comportamento entra mínimo.

### 11.3 Provedor de LLM: Qwen ou OpenAI? — pode esperar até a semana 10

Sem impacto arquitetural, desde que a Regra 2 de §6.1 e o protocolo OpenAI-compatível de §4.5 sejam respeitados. Decidir com base no bake-off, não em preferência.

### 11.4 Infraestrutura de produção — pendência até o fim do desenvolvimento

§9. Não bloqueia código, mas **bloqueia entrega**. Levantar as perguntas de §9.3 com a instituição o quanto antes: o tempo de resposta institucional costuma ser maior que o tempo de implementação.

### 11.5 Publicar nas lojas é requisito formal? — **maior economia potencial da lista**

Resolvido por §4.6 como "não". Precisa de **confirmação explícita do orientador**, porque a resposta contrária arrasta conta Apple (US$ 99/ano, D-U-N-S para organização), conta Google (US$ 25 e, para contas pessoais recentes, um período obrigatório de teste fechado — verificar a política vigente), política de privacidade publicada e prazo de revisão.

**Prazo: semana 1.** Se a resposta for "sim", o cronograma muda, não a arquitetura.

### 11.6 Como o professor entra no sistema?

**Decisão MVP (revista em 21 de outubro de 2026):** o admin cria o professor pelo painel só com nome e e-mail. A conta nasce sem senha utilizável, e o professor recebe um e-mail com o link para definir a própria senha no app. Recuperação de senha self-service entra no mesmo fluxo (§5.3). Continua sem auto-cadastro.

**Por que mudou:** o design do app tem as telas "Esqueceu a senha?", "E-mail enviado" e "Nova senha", e a senha entregue pelo admin passava por mãos demais. O admin deixa de conhecer a senha do professor.

**Consequência a aceitar:** provedor de e-mail vira dependência obrigatória (§11.7). Sem ele, professor novo não consegue entrar.

### 11.7 Provedor de e-mail — obrigatório desde a revisão de §11.6

A fronteira é o backend de e-mail do Django (`EMAIL_BACKEND`), como o storage é a fronteira de mídia: nenhum domínio importa SDK de fornecedor. Em dev, o e-mail sai no terminal do `worker` (backend `console`). Em produção, SMTP de um provedor externo com tier gratuito, em vez de SMTP institucional — menos acoplamento a uma infra que ainda não conhecemos. Trocar de provedor é trocar variável de ambiente.

**Pendente:** escolher o provedor concreto e configurar o domínio remetente (SPF/DKIM), junto com a infraestrutura de produção (§11.4).

**Resolvido em 25/10/2026:** o link deixou de usar `iara://` (não clicável em alguns clientes de e-mail) e passou a apontar para a página web do backend. **Pendente:** em produção, `PASSWORD_RESET_URL` precisa do domínio público da API com `https` — mesma pendência de §11.4.

### 11.8 Escopo de "relatórios básicos"

**Decisão MVP:** três números fixos na tela inicial do painel. Sem filtro de data, sem exportação, sem gráfico, sem tela dedicada. **Revista em 25/10/2026 pela usuária:** a tela de Relatórios ganha dois relatórios fixos com filtro de período e instituição e exportação em CSV e Excel (XLSX), ainda sem gráfico (`prd.md` §4.5). Os três números continuam no Dashboard.

**Proposta — aguardando confirmação:**

| # | Número | Por que este |
|---|---|---|
| 1 | `active_teachers` | Adoção — a métrica que o administrador realmente quer |
| 2 | `lesson_plans_generated` | Uso da funcionalidade principal |
| 3 | `success_rate` — `COMPLETED / total` | Demonstra que o pipeline assíncrono funciona e expõe problema de qualidade do LLM cedo |

**Alternativa forte para o #3:** *custo estimado acumulado de LLM*, que já está persistido (§7.7). Impressiona em banca porque mostra custo instrumentado desde o início — mas só faz sentido se o provedor for pago.

> **Por que isto é um ADR e não um detalhe de tela:** "relatórios" é o item de escopo que mais cresce sem ninguém autorizar. Fixar os três por escrito é o que impede isso.

### 11.9 LGPD e política de privacidade

- Dados de professores são dados pessoais. **Política de privacidade é exigência de loja** — com §4.6, deixa de ser bloqueio de entrega. Continua sendo boa prática.
- **O conteúdo de bem-estar deve ser estritamente de entrega.** Se o app passar a *registrar* estado emocional do professor, o dado muda para categoria sensível. **Decisão: não coletar.**

### 11.10 Quem produz o conteúdo de bem-estar?

Se depende de alguém fora do time entregar textos, PDFs ou vídeos, é **dependência externa de cronograma**. Sistema pronto e vazio não demonstra nada na banca.

**Prazo: semana 1–2.**

---

## 12. Registro de decisões

| # | Decisão | Seção | Reversibilidade | Status |
|---|---|---|---|---|
| 01 | Monolito modular, três processos | 3.1 | Média | Fechada |
| 02 | Django 5 + DRF | 4.2 | Baixa | Fechada |
| 03 | PostgreSQL único, com `JSONB` | 4.3 | Baixa | Fechada |
| 04 | Celery + Redis, plano B em Postgres | 4.4 | **Alta** — 1 dia | Fechada |
| 05 | LLM via protocolo OpenAI-compatível | 4.5 | **Alta** — configuração | Fechada |
| 06 | Provedor de LLM: Qwen ou OpenAI | 4.5, 11.3 | Alta | **Pendente** |
| 07 | Expo SDK 57 + Expo Router + NativeWind | 4.6 | Baixa | Fechada |
| 08 | Painel em React + TanStack + Tailwind | 4.7 | Média | Fechada |
| 09 | Storage abstraído, provedor depois | 4.8 | Alta na abstração | Parcial |
| 10 | JWT com refresh rotativo | 7.6 | Média | Fechada |
| 11 | UUID como PK | 7.3 | Baixa em TCC | Fechada |
| 12 | `AUTH_USER_MODEL` custom, login por e-mail | 7.1 | Baixa em TCC | Fechada |
| 13 | `/api/v1/` desde o primeiro endpoint | 7.4 | **Nenhuma** | Fechada |
| 14 | Cronograma materializado, sem `RRULE` | 7.8 | Baixa | Fechada |
| 15 | `Institution` + `Membership` M2M, escopo MVP | 11.2 | Baixa em TCC | **Fechada** |
| 16 | Sem Docker | 4.11, 8 | Alta | Fechada |
| 17 | Infraestrutura de produção | 9, 11.4 | — | **Pendente** |
| 18 | Distribuição do mobile por APK, sem loja | 4.6 | Alta | Fechada |
| 19 | Admin cria o professor sem senha; convite e recuperação por e-mail; sem auto-cadastro | 11.6 | Alta | Fechada — revista em 21/10/2026 |
| 20 | E-mail pelo backend SMTP do Django; provedor externo com tier gratuito | 11.7 | **Alta** — configuração | Parcial — provedor pendente |
| 21 | Relatórios: três números fixos | 11.8 | Alta | Fechada — falta confirmar quais |
| 22 | Bem-estar não coleta estado emocional | 11.9 | Alta | Fechada |
| 23 | `apps/ia` é pacote importado, não serviço | 3.4, 4.11 | Alta | Fechada |
| 24 | Dois repositórios; schema OpenAPI como elo | 3.4 | Média | Fechada |
| 25 | Código em inglês, texto de usuário em português | 0.1 | Baixa | Fechada |
| 26 | Frontend não usa server functions | 4.7 | Alta | Fechada |
| 27 | Provedor de LLM configurável pelo painel; chave no banco, criptografada (Fernet) | 4.5 | Alta | Fechada — 24/10/2026 |
| 28 | Feedback e refinamento do plano no MVP; refinamento cria novo `LessonPlan`, e o feedback orienta ajuste manual do prompt, sem treino de modelo | 7.7 | Média | **Substituída pela 29** em 06/11/2026 |
| 29 | Feedback por versão do plano: cada geração é uma `LessonPlanGeneration` no mesmo `LessonPlan`; o professor aprova, gera de novo ou detalha, com limite de regenerações por plano. Saem do escopo a avaliação "Bom/Ruim" com comentário, o relatório de aprovação por `prompt_version`/`model_used` e as colunas de avaliação na exportação. Sem treino de modelo | 7.7 | Média | Fechada — 06/11/2026 |

---

## 13. Próximos documentos

| Documento | Cobre | Status |
|---|---|---|
| `architecture-web.md` | Monorepo `professores-ia-web` — `apps/backend`, `apps/ia`, `apps/frontend` | Escrito |
| `architecture-mobile.md` | Repositório `professor-ia-mobile` — app Expo | Escrito |
| `deploy.md` | Depende de §11.4 | Após definição de infra |
