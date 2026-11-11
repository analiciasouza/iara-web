# Arquitetura web — backend: `schedule`, `wellbeing`, `notifications`, `reports` e `ai_providers` (§4.4–§4.8)

Parte de [`architecture-web.md`](architecture-web.md), que traz o índice, o escopo e a convenção de idioma. A numeração das seções (§) é a do documento único original, para que as referências `architecture-web.md §N` continuem valendo.

### 4.4 `schedule`

```python
class Lesson(BaseModel):
    teacher = models.ForeignKey(User, on_delete=models.CASCADE, related_name="lessons")
    lesson_plan = models.ForeignKey(
        "lesson_plans.LessonPlan", null=True, blank=True, on_delete=models.SET_NULL
    )
    title = models.CharField(max_length=200)
    subject = models.CharField(max_length=100, blank=True)
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField()
    location = models.CharField(max_length=200, blank=True)
    class_group = models.CharField(max_length=100, blank=True)  # turma; `location` é a sala
    is_canceled = models.BooleanField(default=False)

    class Meta:
        indexes = [models.Index(fields=["teacher", "starts_at"])]
        constraints = [
            models.CheckConstraint(
                check=Q(ends_at__gt=F("starts_at")), name="lesson_ends_after_start"
            ),
        ]

class Activity(BaseModel):
    lesson = models.ForeignKey(
        Lesson, null=True, blank=True, on_delete=models.CASCADE, related_name="activities"
    )
    teacher = models.ForeignKey(User, on_delete=models.CASCADE, related_name="activities")
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    starts_at = models.DateTimeField()
    is_done = models.BooleanField(default=False)
    reminder_enabled = models.BooleanField(default=True)  # desligado, a varredura pula
    reminder_lead_minutes = models.PositiveIntegerField(
        choices=ReminderLead.choices, default=ReminderLead.MINUTES_30
    )
    remind_at = models.DateTimeField(editable=False)  # starts_at - antecedência, recalculado no save()
    notified_at = models.DateTimeField(null=True, blank=True)
    external_event_id = models.CharField(max_length=255, null=True, blank=True)

    class Meta:
        indexes = [
            models.Index(fields=["remind_at", "notified_at"]),  # varredura de notificações
            models.Index(fields=["teacher", "starts_at"]),      # listagem do app
        ]
```

**`lesson_plan` com `SET_NULL`:** apagar um plano não pode apagar a aula que já aconteceu.

**`teacher` denormalizado em `Activity`,** apesar de alcançável via `lesson`. Atividade pode existir sem aula, e a varredura precisa do professor sem `JOIN` a cada linha.

**Índice `(remind_at, notified_at)` é obrigatório.** A varredura roda a cada 5 minutos; sem ele é full scan permanente.

**Antecedência do lembrete configurável por atividade.** `reminder_lead_minutes` aceita só os valores de `ReminderLead`: 30 min (padrão), 1 h, 1 dia, 3 dias e 7 dias. Os prazos longos atendem compromissos como o exame periódico ocupacional (NR-7), que o professor cadastra como atividade comum — sem tipo próprio, para não estruturar dado de saúde. `remind_at` é materializado em `Activity.save()`, para nenhum caminho de escrita deixá-lo defasado. `update_activity` zera `notified_at` quando `remind_at` muda: remarcar uma atividade já avisada rearma o lembrete.

**Sem recorrência no MVP.** O professor cria cada aula. Se entrar, é task que materializa N semanas — nunca cálculo sob demanda.

### 4.5 `wellbeing`

```python
class WellbeingCategory(BaseModel):
    name = models.CharField(max_length=100, unique=True)
    position = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)

class WellbeingModule(BaseModel):
    category = models.ForeignKey(
        WellbeingCategory, on_delete=models.PROTECT, related_name="modules"
    )
    title = models.CharField(max_length=200)
    summary = models.CharField(max_length=500, blank=True)
    body = models.TextField(blank=True)              # markdown
    link_url = models.URLField(max_length=500, blank=True)    # https público
    link_title = models.CharField(max_length=200, blank=True)
    cover = models.FileField(upload_to="wellbeing/covers/%Y/%m/", blank=True)
    is_published = models.BooleanField(default=False)
    position = models.PositiveIntegerField(default=0)

class MediaKind(models.TextChoices):
    IMAGE = "IMAGE", "Imagem"
    PDF = "PDF", "PDF"
    VIDEO = "VIDEO", "Vídeo"

class WellbeingMedia(BaseModel):
    module = models.ForeignKey(
        WellbeingModule, on_delete=models.CASCADE, related_name="media"
    )
    kind = models.CharField(max_length=20, choices=MediaKind.choices)
    file = models.FileField(upload_to="wellbeing/%Y/%m/")
    caption = models.CharField(max_length=300, blank=True)
    position = models.PositiveIntegerField(default=0)
    size_bytes = models.PositiveBigIntegerField(null=True, blank=True)
    page_count = models.PositiveIntegerField(null=True, blank=True)  # só PDF
```

**`is_published` separa rascunho de conteúdo visível.** O mobile só recebe `is_published=True`; o painel enxerga tudo. Do mesmo jeito, o professor só recebe categoria com `is_active=True` — e só módulo de categoria ativa: desativar a categoria tira do app ela e os módulos dela, sem excluir nada.

**`size_bytes` e `page_count` são calculados no upload** (`services.add_media`). As páginas do PDF vêm do `pypdf`, Python puro, sem dependência de sistema. PDF ilegível é gravado com `page_count` `null`, sem bloquear o upload. A duração de vídeo não é guardada: o app a lê do player, para não trazer `ffprobe` para o servidor. Sem esse campo, o admin edita conteúdo ao vivo na frente dos professores.

**Link público opcional (`link_url` + `link_title`).** Decidido pela usuária em 25/10/2026:

- Um link por módulo, em campos do próprio módulo e não como item de `media` — um tipo novo em `media` quebraria o app mobile já instalado (regra 4 do `CLAUDE.md`). Vale qualquer URL `https` pública, não só vídeo.
- `services.validate_external_link`, chamado por `create_module` e `update_module`, é só sintático, sem resolver DNS. Recusa esquema diferente de `https`, `localhost`, sufixos `.localhost`, `.local` e `.internal` e IP literal não público (privado, loopback, link-local, reservado, multicast, inclusive IPv4 dentro de IPv6).
- Os dois campos andam juntos: URL sem título é erro em `link_title`, e título sem URL também. Os dois vazios removem o link. No `PATCH`, o campo que não veio vale o valor gravado.
- O Django admin salva direto no model; `WellbeingModuleAdminForm` reaplica a mesma regra.

**Capa opcional (`cover`) e limites de upload.** Decididos em 01/11/2026, a pedido da usuária:

- Uma capa por módulo, imagem do card no app; sem capa, o card aparece sem imagem. É campo do próprio módulo, não item de `media`, pelo mesmo motivo do link. `FileField`, não `ImageField`: o `ImageField` exigiria o Pillow só para validar.
- `services.set_cover` aceita JPEG, PNG ou WebP de até 5 MB e apaga do storage a capa anterior; `services.remove_cover` apaga o arquivo e esvazia o campo.
- `services.add_media` passa a conferir o `content_type` do upload contra o `kind` e o tamanho contra o limite do tipo: imagem 10 MB, PDF 50 MB, vídeo 500 MB (o teto que o design já mostrava). Recusa volta `VALIDATION` em `file` ou `cover`. O painel confere os mesmos limites antes de enviar, só para responder mais rápido.

**Nunca montar URL de arquivo à mão.** Sempre `media.file.url` — é isso que permite trocar disco local por S3 sem tocar em código.

### 4.6 `notifications`

```python
class Platform(models.TextChoices):
    IOS = "IOS", "iOS"
    ANDROID = "ANDROID", "Android"

class PushDevice(BaseModel):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="push_devices")
    expo_token = models.CharField(max_length=255, unique=True)
    platform = models.CharField(max_length=20, choices=Platform.choices)
    is_active = models.BooleanField(default=True)

    class Meta:
        indexes = [models.Index(fields=["user", "is_active"])]
```

**`expo_token` é `unique` globalmente, não por usuário.** Um aparelho pertence a uma conta por vez. Se o professor A sai e o professor B entra no mesmo celular, o token migra — não duplica:

```python
def register_device(*, user: User, expo_token: str, platform: str) -> PushDevice:
    device, _ = PushDevice.objects.update_or_create(
        expo_token=expo_token,
        defaults={"user": user, "platform": platform, "is_active": True},
    )
    return device
```

Sem isso, o professor anterior continua recebendo as notificações do aparelho que não é mais dele.

```python
# notifications/services.py
def scan_upcoming_activities() -> int:
    now = timezone.now()
    activities = Activity.objects.filter(
        remind_at__lte=now,
        starts_at__gt=now,
        notified_at__isnull=True,
        is_done=False,
        reminder_enabled=True,
    ).select_related("teacher")

    sent = 0
    for activity in activities:
        if send_reminder(activity):
            with transaction.atomic():
                activity.notified_at = timezone.now()
                activity.save(update_fields=["notified_at", "updated_at"])
                Notification.objects.create(
                    user=activity.teacher,
                    kind=NotificationKind.ACTIVITY_REMINDER,
                    title=REMINDER_TITLE,
                    message=activity.title,
                )
            sent += 1
    return sent
```

**Sem janela fixa: `remind_at <= now` e `starts_at > now`.** Se o beat ou o worker atrasarem, a varredura seguinte envia o que ficou para trás, desde que a atividade não tenha começado. Atividade criada depois do seu `remind_at` é lembrada na varredura seguinte.

**`notified_at` só é gravado após envio aceito.** Falha temporária deixa o campo nulo e a próxima varredura tenta de novo. Isso é a idempotência inteira.

**O sino do app é a tabela `Notification`.** Cada item é gravado por quem gera o aviso, e o app só lê (`GET /notifications/`). Não há estado de lida.

```python
class NotificationKind(models.TextChoices):
    ACTIVITY_REMINDER = "ACTIVITY_REMINDER", "Lembrete de atividade"
    LESSON_PLAN_COMPLETED = "LESSON_PLAN_COMPLETED", "Plano de aula pronto"
    LESSON_PLAN_FAILED = "LESSON_PLAN_FAILED", "Plano de aula não gerado"

class Notification(BaseModel):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="notifications")
    kind = models.CharField(max_length=30, choices=NotificationKind.choices)
    title = models.CharField(max_length=200)
    message = models.CharField(max_length=500)

    class Meta:
        indexes = [models.Index(fields=["user", "-created_at"])]
```

Duas origens:

- **Lembrete de atividade:** gravado na varredura, na mesma transação de `notified_at`, só quando o push foi aceito. A mensagem é o título da atividade, igual ao corpo do push.
- **Fim da geração do plano:** `lesson_plans.run_generation` envia o sinal `generation_finished` (`lesson_plans/signals.py`) ao terminar em `COMPLETED` ou `FAILED`, e `notifications/receivers.py` grava o item. O sinal mantém a dependência num sentido só: `lesson_plans` não importa `notifications`. Esse aviso só vai para o sino, não gera push.

### 4.7 `reports`

Sem models. Endpoints de leitura: os três números do Dashboard, o resumo do dia do app e os dois relatórios da tela de Relatórios (decisão da usuária em 25/10/2026), com exportação em CSV e Excel.

```python
# reports/services.py
def summary() -> dict:
    total = LessonPlan.objects.count()
    completed = LessonPlan.objects.filter(status=PlanStatus.COMPLETED).count()
    return {
        "active_teachers": User.objects.filter(role=Role.TEACHER, is_active=True).count(),
        "lesson_plans_generated": total,
        "success_rate": round(completed / total * 100, 1) if total else 0.0,
    }
```

```python
# reports/services.py — "Atividade do dia" do Início do app
def daily_summary(*, teacher: User, starts_after, starts_before) -> dict:
    return {
        "lesson_plans": LessonPlan.objects.filter(teacher=teacher, created_at__gte=starts_after, created_at__lte=starts_before).count(),
        "lessons": Lesson.objects.filter(teacher=teacher, is_canceled=False, starts_at__gte=starts_after, starts_at__lte=starts_before).count(),
        "activities": Activity.objects.filter(teacher=teacher, starts_at__gte=starts_after, starts_at__lte=starts_before).count(),
    }
```

**O intervalo do dia vem do app**, como em `/schedule/lessons/`: o "hoje" é o do fuso do celular, não o `TIME_ZONE` do servidor. Planos contam em qualquer status; atividades, concluídas ou não.

**Relatórios da tela.** `lesson_plan_report` e `teacher_usage` recebem `start_date`/`end_date` (datas inclusivas no `TIME_ZONE` do servidor; o fim vira o início do dia seguinte, exclusivo) e `institution` (professor com vínculo; em duas instituições, conta nas duas). Uso por professor inclui quem não gerou plano; "último plano" é de todos os tempos. A exportação separa dado e formato: `lesson_plans_table`/`teacher_usage_table` devolvem uma `ReportTable` com valores crus, e `reports/exports.py` a escreve em CSV (`;`, vírgula decimal e BOM UTF-8, para o Excel em pt-BR abrir com acento e em colunas) ou XLSX (`openpyxl`; data e número como valor, cabeçalho fixo e filtro ligado). Nos dois, texto que começa com `=`, `+`, `-` ou `@` não vira fórmula — o tema é digitado pelo professor.

**Existe como domínio separado por disciplina de escopo.** Relatório novo é escopo novo: entra só com decisão registrada no PRD.

### 4.8 `ai_providers`

Provedores de LLM cadastrados pelo administrador. Vários cadastrados, **no máximo um ativo**, garantido por `UniqueConstraint` condicional (`is_active=True`). Decisão e motivo em `architecture-core.md` §4.5.

| Campo | Observação |
|---|---|
| `name`, `provider_type` | `provider_type`: `openai`, `qwen`, `gemini`, `anthropic`, `groq`, `openrouter`, `ollama`, `custom` |
| `base_url`, `model` | Endpoint OpenAI-compatível e modelo |
| `encrypted_api_key` | Fernet com `AI_ENCRYPTION_KEY`. O texto puro nunca é gravado |
| `json_mode`, `timeout_seconds` | Repassados ao `ia.LLMSettings` (padrão `True` e `60`) |
| `price_input_per_million`, `price_output_per_million` | Opcionais. Vencem a tabela de `pricing.py` |
| `is_active` | Só muda por `activate_provider` |

```python
# ai_providers/services.py
create_provider(...)                    # nasce inativo; a chave entra criptografada
update_provider(provider=..., api_key="", **changes)  # chave em branco mantém a atual
delete_provider(provider=...)           # o ativo não pode ser apagado
activate_provider(provider=...)         # transaction.atomic: desativa o anterior e ativa este
get_active_settings() -> ia.LLMSettings | None
```

**`get_active_settings()` é o único ponto em que a chave sai do banco em texto puro**, e só para dentro do `ia.LLMSettings`, que a guarda como `SecretStr`. A chave não vai para log, mensagem de erro nem `raw_response`.

**`lesson_plans.services.run_generation` lê o provedor ativo no início de cada geração**, não no boot do worker: trocar o ativo vale na próxima geração, sem reiniciar nada. Sem provedor ativo, `get_active_settings()` devolve `None` e o `ia` cai nas variáveis `LLM_*` do ambiente. Sem nenhum dos dois, o plano vai para `FAILED` com "Nenhum modelo de IA configurado".

**`AI_ENCRYPTION_KEY`:**
- **Malformada:** o Django não sobe (`ImproperlyConfigured` no `ready()` do app).
- **Ausente:** o Django sobe e o fallback `LLM_*` continua valendo. Só salvar ou ler a chave de um provedor falha, com `EncryptionKeyError`.
- **Trocada:** as chaves salvas ficam ilegíveis (`EncryptionKeyError`) e precisam ser cadastradas de novo.

Nos dois últimos casos, o `run_generation` marca o plano como `FAILED` com mensagem clara. Ele nunca fica em `PROCESSING`.

**API do administrador** em `/api/v1/ai/providers/` (listar, criar, editar, apagar, `/activate/`, `/test/` e `/models/`), só admin. Rotas, códigos de resposta e erros em `architecture-web-backend-api.md` §6.1. `/test/` e `/models/` chamam `check_provider_connection` e `list_provider_models`, que usam `ia.check_connection` e `ia.list_models` com timeout de 10 s e traduzem os erros do `ia` para mensagens pt-BR sem a chave.
