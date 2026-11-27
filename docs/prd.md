# PRD — Plataforma Professores IA

**Documento de produto**, derivado de `docs/architecture/architecture-core.md` (v3.0) e `docs/architecture/architecture-web.md` (v2.0). Descreve **o quê** o produto entrega e **para quem**; a arquitetura descreve **como**. Onde os dois divergirem, a arquitetura é a fonte da verdade técnica e este documento deve ser atualizado.

| | |
|---|---|
| **Versão** | 1.0 |
| **Data** | 4 de setembro de 2026 |
| **Tipo de projeto** | TCC — MVP |
| **Time** | 2 desenvolvedores júnior |
| **Prazo** | 3 meses |
| **Status** | Proposta para validação |

---

## 0. Escopo deste documento

| Este documento responde | Não responde — ver arquitetura |
|---|---|
| Qual problema o produto resolve e para quem | Como as peças se conectam (protocolo, auth, retry) |
| Quais funcionalidades entram no MVP e quais ficam de fora | Modelagem de dados, endpoints, camadas de código |
| Critérios de aceite de cada funcionalidade | Stack, decisões de infraestrutura |
| Métricas de sucesso e riscos de produto | Prompts e tuning do LLM |

**Documentos relacionados:** `architecture-core.md`, `architecture-web.md`. Toda funcionalidade descrita aqui já tem uma peça arquitetural correspondente — este PRD não introduz escopo novo, ele organiza o escopo já decidido em termos de produto.

---

## 1. Visão geral

### 1.1 Problema

Professores — da educação básica ao ensino técnico, à graduação e à pós-graduação — gastam tempo desproporcional planejando aulas, têm dificuldade em manter o cronograma semanal de aulas e atividades organizado, e carecem de suporte estruturado ao próprio bem-estar em uma profissão com alto índice de esgotamento.

### 1.2 Solução

Uma plataforma com dois clientes — **app mobile** para o professor e **painel web** para a administração — apoiada por uma única API, que:

1. Gera planos de aula com IA a partir de poucos parâmetros (disciplina, série, tema, duração).
2. Organiza aulas e atividades em cronograma semanal, com lembrete por notificação push.
3. Disponibiliza conteúdo de bem-estar (textos, PDFs, vídeos) com curadoria da administração.

### 1.3 Por que este documento existe

O sistema é um **MVP de TCC**: o objetivo não é maximizar funcionalidades, é demonstrar em banca um fluxo ponta a ponta funcionando, com decisões de escopo registradas e justificadas — para que corte de escopo, quando necessário, seja deliberado e não acidental.

---

## 2. Usuários e personas

| Persona | Quem é | O que faz no sistema |
|---|---|---|
| **Professor** (`TEACHER`) | Usuário final, professor de qualquer nível de ensino (educação básica, ensino técnico, graduação ou pós-graduação), com o app instalado no celular | Gera planos de aula, consulta e edita seu cronograma, marca atividades como concluídas, recebe lembretes, acessa conteúdo de bem-estar |
| **Administrador** (`ADMIN`) | Equipe interna/institucional, usa o painel web no navegador | Cadastra professores, vincula a instituições, publica conteúdo de bem-estar, acompanha três indicadores de uso |

Um professor pode ter vínculo com **mais de uma instituição** (rede de ensino) sob uma única conta — identidade é da pessoa, não da instituição.

**Fora do MVP:** auto-cadastro do professor, papel intermediário (coordenador), escopo de permissão por instituição — ver §7.

---

## 3. Objetivos e métricas de sucesso

### 3.1 Objetivo do produto

Demonstrar, com um sistema funcional de ponta a ponta, que é possível reduzir o tempo de planejamento de aula de um professor por meio de geração assistida por IA, sem abrir mão de controle sobre cronograma e conteúdo.

### 3.2 Métricas expostas no produto (painel web)

Fixadas por decisão de escopo (`architecture-core.md` §11.8) — três números no Dashboard, sem filtro; o detalhamento com filtro e exportação (CSV e Excel) fica na tela de Relatórios (§4.5):

| Métrica | O que mede | Por que importa |
|---|---|---|
| `active_teachers` | Professores ativos cadastrados | Adoção |
| `lesson_plans_generated` | Total de planos gerados (qualquer status) | Uso da funcionalidade principal |
| `success_rate` | `COMPLETED / total` dos planos gerados | Saúde do pipeline assíncrono e da qualidade do LLM |

### 3.3 Métricas de avaliação do projeto (não expostas na UI, usadas na banca/relatório)

- Latência média de geração de plano (ponta a ponta, do `POST` ao `COMPLETED`).
- Taxa de reparo de schema bem-sucedido vs. `FAILED` por schema inválido.
- Custo médio por plano gerado (via `estimated_cost`), comparado entre provedores no bake-off.
- Taxa de entrega de notificação (enviada vs. aceita pelo Expo Push).

---

## 4. Escopo funcional — o que entra no MVP

### 4.1 Geração de plano de aula com IA

**User story:** Como professor, quero informar disciplina, série, tema e duração da aula e receber um plano estruturado, para não precisar montá-lo do zero.

**Fluxo:**
1. Professor preenche formulário (título, disciplina, série, tema, duração, observações opcionais).
2. Sistema aceita o pedido imediatamente e mostra status "Pendente" — a geração acontece em segundo plano.
3. App consulta o status periodicamente até o plano ficar pronto ("Processando" → "Concluído" ou "Erro").
4. Plano concluído exibe objetivos, passos, recursos e forma de avaliação.
5. Se falhar, professor vê mensagem de erro e pode solicitar nova tentativa.

**Critérios de aceite:**
- [ ] O professor nunca vê a tela travar esperando a IA responder.
- [ ] Todo plano com erro tem uma mensagem legível em português explicando o que houve.
- [ ] O professor pode reenfileirar um plano com erro sem preencher o formulário de novo.
- [ ] Existe um limite diário de gerações por professor (proteção de custo — 20/dia).
- [ ] Cada plano gerado registra qual modelo de IA foi usado e o custo estimado (uso interno/relatório, não exibido ao professor).

**Fora do MVP:** edição do conteúdo gerado pelo professor, exportação em PDF/Word, biblioteca de planos compartilhados entre professores. Feedback e refinamento do plano entraram no MVP em 01/11/2026 e foram redesenhados em 06/11/2026: ver [`prd-lesson-plan-feedback.md`](prd-lesson-plan-feedback.md).

### 4.2 Cronograma semanal (aulas e atividades)

**User story:** Como professor, quero ver minhas aulas e atividades da semana e ser lembrado antes de cada atividade começar.

**Funcionalidades:**
- Criar, editar e cancelar aulas (com plano de aula associado, opcionalmente).
- Criar, editar, apagar e marcar atividades como concluídas, associadas ou não a uma aula.
- Consultar cronograma por período (obrigatoriamente filtrado por data — o app nunca baixa o histórico inteiro).
- Receber notificação push antes do início de uma atividade pendente, com o lembrete ligado por padrão e desligável por atividade, e antecedência escolhida por atividade entre 30 min (padrão), 1 h, 1 dia, 3 dias e 7 dias — os prazos longos cobrem compromissos como o exame periódico ocupacional (NR-7), cadastrado pelo professor como atividade comum. Atividade criada em cima da hora é lembrada na varredura seguinte.
- Ver no Início a "Atividade do dia": planos criados, aulas não canceladas e atividades do dia, no fuso do celular.
- Consultar no sino os avisos recebidos: lembretes de atividade e fim da geração de plano de aula (pronto ou com erro), sem marcar como lido.

**Critérios de aceite:**
- [ ] Editar a data ou a antecedência de uma atividade não exige nenhuma ação extra do professor para "reagendar" o lembrete — o sistema recalcula sozinho, inclusive para atividade já avisada.
- [ ] Uma atividade nunca gera notificação duplicada, mesmo se o sistema tiver ficado fora do ar temporariamente.
- [ ] Cada lembrete enviado por push aparece uma vez só no sino.
- [ ] Apagar um plano de aula não apaga aulas já cadastradas que o referenciam.
- [ ] Cada aula tem horário de início antes do horário de término (validado).

**Fora do MVP:** recorrência automática ("toda terça às 14h" gerando ocorrências futuras sozinha — modelada, mas não implementada como cálculo dinâmico), integração com Google Calendar (campo preparado, sincronização não implementada), visão de cronograma por instituição.

### 4.3 Bem-estar do professor

**User story:** Como professor, quero acessar conteúdo curado sobre bem-estar (textos, PDFs, vídeos), organizado por categoria.

**Funcionalidades:**
- Listar categorias de bem-estar.
- Listar e visualizar módulos publicados, com capa opcional, suas mídias e, quando houver, um link público opcional (ex.: vídeo do YouTube) com título próprio.
- (Administração) Criar, editar, apagar módulos, fazer upload de mídia (vários arquivos de uma vez, com limite de tamanho por tipo), enviar ou remover a capa e definir ou remover o link; controlar o que está publicado vs. rascunho; cadastrar, editar, ativar/desativar e excluir categorias (categoria inativa some do app junto com seus módulos; excluir só sem módulo vinculado — decisão da usuária em 26/10/2026).

**Critérios de aceite:**
- [ ] Professor nunca vê conteúdo em rascunho.
- [ ] O link do módulo é no máximo um, só `https` para endereço público e sempre acompanhado de título.
- [ ] Mídia carrega diretamente do storage, sem depender do backend estar disponível no momento do download.
- [ ] **O sistema não coleta estado emocional do professor** — o conteúdo é de entrega (leitura/visualização), nunca de registro. Decisão de produto explícita por proteção de dado sensível (LGPD).

**Fora do MVP:** qualquer telemetria de humor/estado emocional, recomendação personalizada de conteúdo, comentários ou avaliação de módulos.

### 4.4 Administração — cadastro de professores e instituições

**User story:** Como administrador, quero cadastrar professores e vinculá-los a instituições, para que possam acessar o app com suas próprias credenciais.

**Funcionalidades:**
- Criar, listar, editar, desativar e excluir instituições, em tela própria do painel (§5). Desativar não afeta os professores já vinculados; só impede vínculo novo. Excluir só sem professor vinculado.
- Cadastrar professor (nome e e-mail) e vincular a uma ou mais instituições. O professor recebe um e-mail para definir a própria senha no app.
- Listar, detalhar e desativar professores.

**Critérios de aceite:**
- [ ] Um professor nunca é duplicado — mesmo e-mail sempre resolve para a mesma conta.
- [ ] Apagar uma instituição com professores vinculados **falha** — nunca cascateia e apaga o vínculo silenciosamente.
- [ ] O plano de aula de um professor continua acessível a ele se ele mudar de instituição ou se a instituição for desativada.
- [ ] O administrador nunca conhece a senha do professor: a conta nasce sem senha utilizável e só o link do convite permite defini-la.

**Fora do MVP (documentado, não implementado):** auto-cadastro do professor, reenvio do convite pelo painel (o professor usa "Esqueceu a senha?"), papel diferenciado por vínculo (ex.: coordenador em uma escola, professor em outra), escopo de permissão por instituição (hoje, administrador vê tudo globalmente).

### 4.5 Relatórios

Ver métricas em §3.2. **Revisto em 25/10/2026 pela usuária:** além dos três números do Dashboard, uma tela de Relatórios com dois relatórios fixos — planos de aula (totais por status, taxa de sucesso, tempo médio de geração, recortes por disciplina e série) e uso por professor (planos no período, concluídos, último plano, instituições) —, filtro por período (padrão: últimos 30 dias) e instituição, e exportação em CSV e Excel (XLSX). Sem gráfico. Relatório novo é escopo novo, não ajuste.

### 4.6 Autenticação

**User story:** Como usuário (professor ou administrador), quero fazer login com e-mail e senha e permanecer conectado sem precisar reautenticar a cada poucos minutos.

**Critérios de aceite:**
- [ ] Login por e-mail (não há conceito de "usuário" separado do e-mail).
- [ ] Sessão longa (até 14 dias) sem exigir novo login, com renovação automática e transparente ao usuário.
- [ ] Se o token de sessão for revogado ou expirar de vez, o usuário retorna à tela de login sem erro confuso.
- [ ] Dispositivo perdido/trocado não deixa a conta vulnerável indefinidamente (expiração de sessão finita).
- [ ] "Esqueceu a senha?" e o convite enviam por e-mail um link de uso único, válido por 72 horas, que abre a página web "Definir senha" do backend — no celular ou no computador (decisão da usuária, 25/10/2026). A resposta é a mesma para e-mail com ou sem conta.
- [ ] A nova senha (convite, recuperação ou troca logada) exige no mínimo 8 caracteres, uma maiúscula, uma minúscula, um número e um caractere especial.
- [ ] Definir a senha pelo link encerra as sessões abertas da conta.

**Fora do MVP:** login social (Google, etc.), autenticação multifator, "lembrar-me" configurável pelo usuário.

### 4.7 Modelo de IA

**User story:** Como administrador, quero escolher o provedor e o modelo de IA e cadastrar a chave pelo painel, para trocar de provedor sem mexer no servidor.

**Critérios de aceite:**
- [ ] Vários provedores cadastrados, um ativo. A troca vale a partir da próxima geração de plano.
- [ ] A chave nunca é exibida de volta: o painel mostra só os 4 últimos caracteres.
- [ ] Sem provedor configurado, a geração falha com mensagem clara, sem ficar presa em "processando".

---

## 5. Telas — painel administrativo

Escopo travado em **sete telas**, decisão de produto para proteger o cronograma (o front-end React é construído do zero, sem biblioteca de componentes pronta). Eram quatro; em 25/10/2026 a usuária aprovou três telas próprias: "Modelo de IA" (antes um bloco do Dashboard), "Instituições" (antes só um atalho no diálogo de vínculo) e "Relatórios" (§4.5):

| Tela | Conteúdo |
|---|---|
| Login | E-mail + senha |
| Dashboard | Os três números de uso (§3.2) |
| Relatórios | Planos de aula e uso por professor, com filtro de período e instituição e exportação em CSV e Excel (§4.5) |
| Professores | Tabela, criar/editar, vincular a instituição |
| Instituições | Tabela, cadastrar, editar, desativar, excluir. O vínculo com o professor continua em Professores |
| Bem-estar | Tabela de módulos com miniatura da capa, CRUD, capa, upload de mídia, link opcional |
| Configurações | Na base do menu lateral. Seção Modelo de IA: aviso de impacto no aplicativo, provedor em uso, tabela dos cadastrados, cadastrar/editar/ativar/excluir (§4.7) |

**Regra de produto:** nenhuma tela nova entra sem que outra saia. Qualquer pedido de nova tela é, por definição, uma renegociação de escopo — não uma adição. O app mobile (professor) tem seu escopo de tela descrito em `architecture-mobile.md` (fora deste PRD).

---

## 6. Requisitos não funcionais

| Categoria | Requisito | Origem/justificativa |
|---|---|---|
| **Disponibilidade** | Geração de plano nunca trava a UI; sistema informa "aceito" ou "indisponível" imediatamente | Fila assíncrona — I/O de LLM leva de 10s a 60s+ |
| **Confiabilidade de notificação** | Lembrete idempotente, sobrevive a reinício do sistema, autorrecupera janelas perdidas | Varredura periódica com estado no banco, não em fila |
| **Privacidade** | Nenhum dado de estado emocional é coletado; recurso de outro professor nunca é acessível, nem por erro de permissão | LGPD; isolamento por professor a nível de consulta |
| **Custo previsível** | Limite diário de geração por professor; metadados de custo capturados desde o primeiro plano gerado | Orçamento de LLM é finito e pode ser esgotado por bug de retry no cliente |
| **Compatibilidade retroativa** | Contrato de API não pode quebrar um app mobile já instalado que não foi atualizado | Versão do app no celular do professor não é controlável pela equipe |
| **Idioma** | Todo texto visível ao usuário é em português; toda mensagem de erro da API é em português | Público-alvo é professor brasileiro |
| **Portabilidade de infraestrutura** | Nenhuma funcionalidade assume um provedor específico de nuvem, storage ou LLM | Infraestrutura de produção é decidida pela instituição, ainda desconhecida |
| **Desempenho de listagem** | Toda listagem é paginada; cronograma exige filtro de período obrigatório | Evita que o app baixe histórico inteiro na primeira abertura |

---

## 7. Fora de escopo do MVP (explícito)

Itens **avaliados e conscientemente adiados** — não esquecidos:

| Item | Por quê está fora |
|---|---|
| Publicação em loja de aplicativos (App Store / Play Store) | Custo de contas comerciais e processo de revisão não cabem no prazo; distribuição é por APK direto + Expo Go. **Requer confirmação do orientador** — se vira requisito formal, o cronograma muda |
| Auto-cadastro de professor | Administrador cadastra diretamente; o professor só define a senha pelo convite |
| Escopo de permissão por instituição | Administrador enxerga tudo globalmente no MVP |
| Recorrência automática de aulas | Cada aula é criada individualmente; recorrência exigiria geração antecipada de ocorrências, não cálculo dinâmico |
| Integração com Google Calendar | Escopo próprio de consentimento e sincronização bidirecional; apenas um campo de preparação existe no modelo de dados |
| Registro de estado emocional no módulo de bem-estar | Mudaria a categoria do dado para sensível sob LGPD — decisão de não coletar |
| Notificação em tempo real (WebSocket) | Consulta periódica (polling) resolve com uma fração da complexidade, aceitável dado que o usuário já espera a geração demorar |
| Gráficos e relatórios além dos dois da tela de Relatórios | Números e tabelas bastam; filtro e exportação (CSV e Excel) entraram em 25/10/2026 (§4.5) |

---

## 8. Riscos de produto

| Risco | Impacto no produto | Mitigação |
|---|---|---|
| Qualidade do plano gerado insuficiente em português pedagógico | Professor descarta a funcionalidade central | Bake-off entre provedores de LLM na semana 5–6; validação de schema obrigatória |
| Custo de geração acima do previsto | Limite de geração precisa ficar mais restritivo que o desejável | Metadados de custo desde o primeiro plano; throttling por professor |
| Conteúdo de bem-estar não pronto a tempo | Módulo entregue vazio não demonstra valor na banca | Responsável definido na semana 1–2 (dependência externa ao time de dev) |
| Escopo do painel consumir tempo do mobile | App mobile — onde está o valor percebido pelo professor — atrasa | Escopo do painel travado em 7 telas; componentes prontos em vez de construídos do zero |
| Publicação em loja virar requisito tardio | Cronograma muda no meio do projeto | Confirmação explícita do orientador na semana 1 |
| Infraestrutura de produção liberada tarde ou menor que o esperado | Demonstração final compromete o prazo | Ver `architecture-core.md` §9; nenhuma funcionalidade bloqueia por decisão de infra |

---

## 9. Dependências e pendências abertas

Itens que **não bloqueiam desenvolvimento**, mas precisam de decisão de produto/negócio antes da entrega final:

| # | Pendência | Prazo sugerido | Quem decide |
|---|---|---|---|
| 1 | Publicar em loja é requisito formal? | Semana 1 | Orientador |
| 2 | Quem produz o conteúdo de bem-estar (textos/PDFs/vídeos)? | Semana 1–2 | Time + orientador |
| 3 | Provedor de LLM final — Qwen ou OpenAI | Semana 10 (após bake-off) | Time, com base em qualidade e custo observados |
| 4 | Infraestrutura de produção (onde o backend e o painel rodam) | Assim que possível — resposta institucional costuma ser lenta | Instituição/universidade |
| 5 | Confirmação dos três números do relatório (§3.2) | Antes da implementação de `reports` | Orientador/banca |

---

## 10. Glossário de produto

| Termo no produto | Significado |
|---|---|
| Plano de aula | Documento estruturado (objetivos, passos, recursos, avaliação) gerado por IA a partir dos parâmetros do professor |
| Aula | Um evento agendado no cronograma do professor, opcionalmente ligado a um plano de aula |
| Atividade | Uma tarefa pontual do professor, com horário, que pode ou não pertencer a uma aula, e que gera lembrete |
| Cronograma | Visão semanal/por período de aulas e atividades do professor |
| Módulo de bem-estar | Unidade de conteúdo (texto + mídia + link opcional) sobre bem-estar do professor, organizada por categoria |
| Instituição | Escola ou rede de ensino à qual um professor está vinculado |
| Vínculo | A relação entre um professor e uma instituição — um professor pode ter vários |

---

## 11. Rastreabilidade com a arquitetura

Cada seção deste PRD corresponde a uma peça já decidida na arquitetura — nenhum requisito aqui deveria exigir uma decisão arquitetural nova sem que ambos os documentos sejam atualizados juntos:

| Seção do PRD | Ver em `architecture-core.md` | Ver em `architecture-web.md` |
|---|---|---|
| §4.1 Geração de plano, feedback e refinamento | §5.1 (fluxo), §7.7 (metadados), decisão 29 | §4.3 `lesson_plans`, §8 `apps/ia` |
| §4.2 Cronograma | §5.2 (notificação), §7.8 (materialização) | §4.4 `schedule`, §4.6 `notifications` |
| §4.3 Bem-estar | §5.4 (mídia) | §4.5 `wellbeing` |
| §4.4 Administração | §11.2 (`Institution`/`Membership`) | §4.2 `accounts` |
| §4.5 Relatórios | §11.8 | §4.7 `reports` |
| §4.6 Autenticação | §5.3, §7.6 | §12.3 (painel) |
| §4.7 Modelo de IA | §4.5 (decisão 27) | §4.8 `ai_providers`, §8.3 |
| §5 Telas do painel | §4.7, §10.1 | §11 |
| §6 Requisitos não funcionais | §1.2, §7 (contratos transversais) | §5, §6.3, §6.4 |
| §9 Pendências | §11 (Decisões pendentes) | §18 |
