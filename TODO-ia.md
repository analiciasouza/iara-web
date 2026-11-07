# TODO — Integração com a IA

Checklist da integração real de `apps/ia` com um provedor de LLM. O backend fica em [`TODO-backend.md`](TODO-backend.md) e o painel em [`TODO-frontend.md`](TODO-frontend.md). Fonte da verdade do desenho atual: `docs/architecture/architecture-web-ia.md` §8.

## Objetivo

O administrador escolhe o provedor e o modelo de IA e cadastra a chave **pelo painel web**, na tela "Modelo de IA" (`/ai-models`). Até 25/10/2026 era um bloco do Dashboard. A troca vale a partir da próxima geração de plano, sem editar o `.env`, sem reiniciar o worker e sem tocar em código.

## Ponto de partida (o que já existe)

- `apps/ia` fala o protocolo OpenAI (`/v1/chat/completions`) e lê `LLM_BASE_URL`, `LLM_MODEL` e `LLM_API_KEY` de `os.environ` a cada chamada
- Prompt `v1`, validação Pydantic com uma tentativa de reparo, erro temporário/permanente, task na fila `llm` com retry. 23 testes, 100% de cobertura
- Nunca rodou contra um provedor real

**Lacunas encontradas:**
- A configuração só vem do ambiente: não dá para trocar de provedor em tempo de execução
- O preço por modelo está fixo em `pricing.py`: com um modelo fora da tabela, o custo sai zerado
- `response_format={"type": "json_object"}` está fixo em `client.py`, e nem todo provedor compatível aceita
- **Bug:** se faltar uma variável `LLM_*`, o `os.environ[...]` levanta `KeyError`. A exceção não é `LLMPermanentError`, então `run_generation` não a trata e o plano fica preso em `PROCESSING` para sempre

## Desenho

```
Tela "Modelo de IA" (/ai-models)
  → /api/v1/ai/providers/ (só administrador)
  → banco: AIProvider (URL, modelo, chave criptografada, is_active)
  → lesson_plans.services.run_generation lê o provedor ativo a cada geração
  → ia.generate_lesson_plan(context, settings=LLMSettings(...))
```

- **Vários provedores cadastrados, um ativo.** Cada provedor (OpenAI, Qwen, Gemini, Claude, Groq, OpenRouter, Ollama local, outro compatível) é um registro com a própria chave. Trocar é marcar outro como ativo, sem redigitar a chave
- **Chave criptografada no banco** (Fernet, do pacote `cryptography`). A chave de criptografia `AI_ENCRYPTION_KEY` é a única coisa que fica no `.env`. Se ela se perder, as chaves salvas precisam ser cadastradas de novo
- **A chave nunca sai do backend:** campo só de escrita na API, a tela mostra só os 4 últimos caracteres, e ela nunca vai para log, mensagem de erro nem `raw_response`
- **`apps/ia` continua puro (regra 2):** não acessa banco nem Django. Recebe um `LLMSettings` explícito de quem chama. O fallback para as variáveis `LLM_*` do ambiente continua valendo para dev, testes e `python -m ia.check`
- **Sem reinício do worker:** a configuração é lida do banco no início de cada geração, não no boot do processo
- **Contrato:** os endpoints novos são aditivos em `/api/v1/` e não mudam nada que o app mobile usa (regra 4)

## Fase IA-1 — `apps/ia` aceita configuração explícita

- [x] `src/ia/config.py`: `LLMSettings` (Pydantic, imutável) com `base_url`, `api_key`, `model`, `json_mode`, `timeout_seconds` e os preços opcionais por milhão de tokens. `settings_from_env()` monta o objeto a partir das variáveis `LLM_*`
- [x] `generate_lesson_plan(context, settings=None)`: sem `settings`, usa `settings_from_env()`. `client.py` usa `timeout` e só manda `response_format` com `json_mode` ligado
- [x] Configuração ausente ou inválida vira `LLMPermanentError`, com mensagem em pt-BR que diz o que falta, sem a chave. Isso corrige o plano preso em `PROCESSING`
- [x] `estimate_cost` usa o preço do `LLMSettings` quando informado e a tabela de `pricing.py` como fallback. Modelo desconhecido gera `logging.warning`
- [x] Funções públicas novas: `ia.list_models(settings)` (`GET /v1/models` do provedor) e `ia.check_connection(settings)` (pedido mínimo, devolve modelo, latência e tokens). As duas mapeiam erro para as exceções do pacote
- [x] `ia.__all__` ganha `LLMSettings`, `list_models` e `check_connection`. `test_public_api.py` atualizado
- [x] `python -m ia.check`: roda `check_connection` com a configuração do ambiente, para depurar fora do Django
- [x] Testes com mock só na fronteira de rede: settings explícito × ambiente, `json_mode`, timeout, configuração faltando, preço do settings × tabela, `list_models`, `check_connection`, chave fora de toda mensagem de erro
- [x] `architecture-web-ia.md` §8.2–§8.4 atualizados (superfície pública, configuração vinda de quem chama)
- [x] `ruff check` e `pytest --cov` verdes, cobertura ≥ 90% no código novo (regra 12)

## Fase IA-2 — Backend: provedores guardados no banco

- [x] App novo `ai_providers` (registrado no glossário de `architecture-web.md` §0.1), em `INSTALLED_APPS` e no `--cov` do `pytest.ini`
- [x] `AIProvider(BaseModel)`: `name`, `provider_type` (choices: `openai`, `qwen`, `gemini`, `anthropic`, `groq`, `openrouter`, `ollama`, `custom`), `base_url`, `model`, `encrypted_api_key`, `json_mode`, `timeout_seconds`, `price_input_per_million`/`price_output_per_million` (opcionais), `is_active`. `UniqueConstraint` condicional garante no máximo um ativo
- [x] `crypto.py`: `encrypt`/`decrypt` com Fernet e `AI_ENCRYPTION_KEY`. Chave malformada derruba a inicialização. Chave ausente não derruba (decisão de 24/10/2026): o fallback `LLM_*` segue valendo e só o uso de um provedor do banco falha, com erro claro e o plano em `FAILED`
- [x] `services.py`: `create_provider`, `update_provider` (chave em branco mantém a atual), `delete_provider` (o ativo não pode ser apagado), `activate_provider` (desativa o anterior na mesma transação) e `get_active_settings() -> ia.LLMSettings`
- [x] `lesson_plans.services.run_generation` chama `get_active_settings()` e passa o resultado para `ia.generate_lesson_plan`. Sem provedor ativo no banco, cai no fallback do ambiente. Sem nenhum dos dois, o plano vai para `FAILED` com a mensagem "Nenhum modelo de IA configurado."
- [x] `AI_ENCRYPTION_KEY` no `apps/backend/.env.example`, com o comando que gera uma chave nova
- [x] Testes: criptografia ida e volta, constraint de um ativo, troca de ativo, update sem chave, `run_generation` usando o provedor do banco, fallback e ausência total
- [x] Docs: domínio novo em `architecture-web-backend-domains-support.md` e decisão registrada em `architecture-core.md` (chave no banco, criptografada)

## Fase IA-3 — Backend: endpoints do administrador

- [x] `AIProviderViewSet` em `/api/v1/ai/providers/` (listar, criar, editar, apagar), com a mesma permissão de administrador de `/teachers/`. Professor recebe 403, como em `/teachers/`: a regra 8 vale para recurso de outro professor, e provedor de IA não tem dono
- [x] `POST /ai/providers/{id}/activate/` torna o provedor ativo
- [x] `POST /ai/providers/{id}/test/` roda `ia.check_connection` com timeout curto e devolve modelo e latência, ou erro no contrato padrão
- [x] `GET /ai/providers/{id}/models/` lista os modelos do provedor, para a tela oferecer um select em vez de campo livre
- [x] Serializer: `api_key` só de escrita, `api_key_last4` só de leitura. Erros do provedor traduzidos para pt-BR no contrato `{ "error": ... }`
- [x] `@extend_schema` com o serializer de resposta certo (evitar o defeito já visto em outros endpoints) e `bun run gen:api` para regenerar `types.gen.ts`
- [x] Testes de view: permissão, isolamento, chave nunca na resposta, ativação, teste de conexão e listagem de modelos com `ia` mockado
- [x] Docs: endpoints em `architecture-web-backend-api.md`

## Fase IA-4 — Painel: bloco "Modelo de IA" no Dashboard

- [x] **Design:** o bloco não existe no Figma. Montado com os tokens e primitivos existentes; proposta aprovada pela usuária sem frame no Figma (registrado em `frontend-design-guidelines.md` §7)
- [x] Hooks em `src/api/` (`useAIProviders`, `useCreateAIProvider`, `useUpdateAIProvider`, `useActivateAIProvider`, `useTestAIProvider`, `useAIProviderModels`), com chaves em `queryKeys` e invalidação nas mutações
- [x] Bloco no Dashboard: provedor ativo (nome, modelo, chave mascarada `••••1234`) e lista dos cadastrados, com a ação "Ativar"
- [x] Diálogo de cadastro/edição: tipo de provedor (preenche a URL padrão), URL, chave (campo de senha, em branco na edição significa "manter a atual"), modelo (select vindo de `/models/`, com campo livre de reserva) e os opcionais em "Avançado"
- [x] Botão "Testar conexão", com o resultado anunciado (`aria-live`)
- [x] Estados de carregando, vazio ("Nenhum modelo de IA configurado"), erro e com dados. Erros do backend vão para os campos do formulário
- [x] Testes `vitest`: listagem, cadastro, edição sem trocar a chave, ativação, teste de conexão, erro de validação. `biome ci`, `tsc --noEmit` e `bun run build` verdes, cobertura ≥ 90%
- [x] Docs: `prd.md` §5 e `architecture-web-frontend.md` (Dashboard com o bloco), `CLAUDE.md` e `AGENTS.md` (seção "Escopo do painel web")

## Fase IA-5 — Primeira geração real e troca pelo painel

- [x] Cadastrar um provedor real pelo painel, "Testar conexão" verde. DeepSeek (25/10/2026), tipo "Outro compatível", URL `https://api.deepseek.com`, `json_mode` ligado
- [x] Com `honcho` rodando: `POST /api/v1/lesson-plans/` → o plano chega a `COMPLETED`, com `content`, `model_used`, tokens, `estimated_cost` e `prompt_version` gravados. Resultado: `COMPLETED` em 9,1 s, JSON válido na primeira tentativa (sem reparo), 189 tokens de entrada e 931 de saída, `prompt_version` `v1`. O cadastro pedia `deepseek-chat` e o provedor gravou `deepseek-flash` em `model_used`: é um apelido, e o banco guarda o nome que o provedor devolve. `estimated_cost` saiu zerado porque os preços do provedor ficaram em branco e o modelo não está em `pricing.py`
- [ ] Cadastrar um segundo provedor, ativar pelo painel e gerar de novo **sem reiniciar o worker**. É a prova da troca dinâmica. **Pendente:** à espera de um segundo provedor. Alternativa possível: um segundo cadastro do DeepSeek com `deepseek-v4-pro`
- [ ] Caminhos de erro de verdade: chave inválida → `FAILED` com mensagem; modelo inexistente → `FAILED`; provedor fora do ar → retry da task. **Pendente**, junto com o item anterior
- [ ] Revisar o prompt `v1` com as respostas reais e subir para `v2` se mudar (pendência da Fase 2 do backend). **Parcial:** a primeira resposta (Matemática, 6º ano) veio coerente, em pt-BR, com as etapas somando exatamente os 50 min pedidos; ainda não há motivo para `v2`. Falta revisar com mais contextos e provedores

**Testes pendentes da IA-5.** Cada um é um cadastro novo no painel. Ao terminar, reativar o provedor bom e excluir os cadastros de teste.

- [ ] **Troca dinâmica:** cadastrar e ativar um segundo provedor real, ou o DeepSeek com outro modelo (`deepseek-v4-pro`). Gerar um plano sem reiniciar o worker e conferir que `model_used` mudou em relação a `deepseek-flash`
- [ ] **Chave inválida:** cadastro com a URL certa e a chave `sk-invalida`, depois ativar e gerar. Esperado: `FAILED`, com `error_message` em pt-BR e sem a chave
- [ ] **Modelo inexistente:** cadastro com a chave certa e o modelo `modelo-que-nao-existe`, depois ativar e gerar. Esperado: `FAILED`, com mensagem
- [ ] **Provedor fora do ar:** cadastro com a URL `http://localhost:9`, depois ativar e gerar. Esperado: retry da task visível no log do worker (`worker.1` no `honcho`) e, esgotadas as tentativas, `FAILED`
- [x] **Geração nunca presa em `PROCESSING`** (26/10/2026): tentativas esgotadas, timeout (`LESSON_PLAN_GENERATION_TIME_LIMIT`) e worker morto (varredura no beat) viram `FAILED`, liberando o `/retry/`
- [ ] **Custo:** preencher os preços do DeepSeek em "Avançado", gerar de novo e conferir `estimated_cost` diferente de zero

## Fase IA-6 — Comparação de provedores e decisão

- [ ] Conjunto fixo de 5 a 10 contextos (disciplinas e séries variadas), gerado com cada provedor candidato
- [ ] Comparar: JSON válido na primeira tentativa, necessidade de reparo, qualidade (avaliada pela equipe), latência e custo por plano
- [ ] Registrar a escolha em `docs/prd.md` §9 e `architecture-core.md` §11 e fechar a pendência "Provedor de LLM final" do `TODO-backend.md` e do `CLAUDE.md`
- [ ] Ajustar a tabela de `pricing.py` para os modelos escolhidos

## Fase IA-7 — Feedback, refinamento e prompt `v2`

Decisão de 01/11/2026, com feedback e refinamento redesenhados em 06/11/2026 (decisão 29, substitui a 28). Produto em [`docs/prd-lesson-plan-feedback.md`](docs/prd-lesson-plan-feedback.md); entrega do backend em [`TODO-backend.md`](TODO-backend.md).

- [x] Escopo: PRD, arquitetura e decisão 29 de `architecture-core.md`
- [ ] Prompt `v2`: guardar antes a linha de base da `v1` com contextos fixos, implementar em `prompts.py`, validar a soma das durações e comparar as duas versões
- [x] Refinamento no pacote: `build_refinement_messages`, escolhida por `build_messages` quando o contexto traz `previous_content` e `refinement_instructions`; `ia.build_prompt` na superfície pública
- [x] Feedback por versão no backend: `LessonPlanGeneration`, `POST /lesson-plans/{id}/feedback/` e limite de regenerações
- [ ] App mobile, em `professor-ia-mobile`: botões Ok, Não e Detalhar
