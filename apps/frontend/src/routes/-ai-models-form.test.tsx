import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AIProvider } from "#/api/ai-providers";
import {
	ACTIVE_PROVIDER,
	AI_PROVIDERS_ROUTE,
	aiProviderRoute,
	BROKEN_KEY_PROVIDER,
	CREATE_AI_PROVIDER_ROUTE,
	GROQ_PROVIDER,
	modelsRoute,
	providerPage,
	testRoute,
} from "#/test/ai-provider-fixtures";
import {
	deferredResponse,
	errorResponse,
	jsonResponse,
	requestsTo,
} from "#/test/http";
import type { RouteHandlers } from "#/test/open-admin-page";
import {
	chooseOption,
	openAIModelsPage,
	providerRow,
} from "#/test/open-ai-models-page";

vi.mock("@tanstack/react-devtools", () => ({ TanStackDevtools: () => null }));

const GROQ_MODELS = { models: ["llama-3.3-70b", "mixtral-8x7b"] };
const UPDATE_GROQ = aiProviderRoute("PATCH", GROQ_PROVIDER.id);

function withList(
	handlers: RouteHandlers = {},
	providers: AIProvider[] = [ACTIVE_PROVIDER, GROQ_PROVIDER],
) {
	return {
		[AI_PROVIDERS_ROUTE]: () => jsonResponse(200, providerPage(providers)),
		[modelsRoute(GROQ_PROVIDER.id)]: () => jsonResponse(200, GROQ_MODELS),
		...handlers,
	};
}

async function openEditDialog(name = "Groq rápido") {
	const user = userEvent.setup();
	await user.click(
		within(await providerRow(name)).getByRole("button", {
			name: `Editar ${name}`,
		}),
	);
	const dialog = await screen.findByRole("dialog", {
		name: "Editar modelo de IA",
	});
	return { user, dialog };
}

async function openCreateDialog() {
	const user = userEvent.setup();
	await user.click(
		await screen.findByRole("button", { name: "Adicionar modelo" }),
	);
	const dialog = await screen.findByRole("dialog", {
		name: "Adicionar modelo de IA",
	});
	return { user, dialog };
}

describe("Modelo de IA — cadastrar modelo de IA", () => {
	it("cadastra e segue no diálogo em modo de edição, com teste e modelos", async () => {
		const created: AIProvider = {
			...GROQ_PROVIDER,
			name: "Groq novo",
			model: "llama-3.3-70b",
		};
		const { fetchMock } = openAIModelsPage(
			withList(
				{
					[CREATE_AI_PROVIDER_ROUTE]: () => jsonResponse(201, created),
				},
				[],
			),
		);
		const { user, dialog } = await openCreateDialog();

		// No cadastro não há id: nem teste nem lista de modelos.
		expect(
			within(dialog).queryByRole("button", { name: "Testar conexão" }),
		).not.toBeInTheDocument();

		await chooseOption(user, dialog, "Tipo de provedor", "Groq");
		expect(within(dialog).getByLabelText("URL da API")).toHaveValue(
			"https://api.groq.com/openai/v1",
		);
		await user.type(within(dialog).getByLabelText("Nome"), "Groq novo");
		await user.type(within(dialog).getByLabelText("Chave da API"), "gsk-1234");
		await user.type(within(dialog).getByLabelText("Modelo"), "llama-3.3-70b");
		await user.click(within(dialog).getByRole("button", { name: "Cadastrar" }));

		const editDialog = await screen.findByRole("dialog", {
			name: "Editar modelo de IA",
		});
		expect(
			within(editDialog).getByText(
				"Modelo cadastrado e ainda inativo. Teste a conexão antes de ativá-lo.",
			),
		).toBeInTheDocument();
		expect(
			within(editDialog).getByRole("button", { name: "Testar conexão" }),
		).toBeEnabled();
		expect(
			await within(editDialog).findByRole("combobox", { name: "Modelo" }),
		).toHaveTextContent("llama-3.3-70b");
		expect(within(editDialog).getByLabelText("Chave da API")).toHaveValue("");
		expect(
			within(editDialog).getByText(/Deixe em branco para manter a chave atual/),
		).toBeInTheDocument();

		const [request] = requestsTo(fetchMock, CREATE_AI_PROVIDER_ROUTE);
		expect(request.body).toEqual({
			provider_type: "groq",
			name: "Groq novo",
			base_url: "https://api.groq.com/openai/v1",
			api_key: "gsk-1234",
			model: "llama-3.3-70b",
			json_mode: true,
			timeout_seconds: 60,
			price_input_per_million: null,
			price_output_per_million: null,
		});
		expect(requestsTo(fetchMock, modelsRoute(created.id))).toHaveLength(1);

		await user.click(
			within(editDialog).getByRole("button", { name: "Cancelar" }),
		);
		expect(
			await screen.findByText("Modelo Groq novo cadastrado."),
		).toBeInTheDocument();
	});

	it("valida o óbvio no cliente, sem enviar", async () => {
		const { fetchMock } = openAIModelsPage(withList());
		const { user, dialog } = await openCreateDialog();

		await user.click(within(dialog).getByRole("button", { name: "Cadastrar" }));

		expect(
			await within(dialog).findByText("Selecione o tipo de provedor."),
		).toBeInTheDocument();
		expect(within(dialog).getByText("Informe a chave da API.")).toBeVisible();
		expect(within(dialog).getByLabelText("Nome")).toHaveAttribute(
			"aria-invalid",
			"true",
		);
		expect(requestsTo(fetchMock, CREATE_AI_PROVIDER_ROUTE)).toHaveLength(0);
	});

	it("troca de tipo só substitui a URL padrão, nunca a digitada", async () => {
		openAIModelsPage(withList());
		const { user, dialog } = await openCreateDialog();
		const url = within(dialog).getByLabelText("URL da API");

		await chooseOption(user, dialog, "Tipo de provedor", "OpenAI");
		expect(url).toHaveValue("https://api.openai.com/v1");
		await chooseOption(user, dialog, "Tipo de provedor", "Gemini");
		expect(url).toHaveValue(
			"https://generativelanguage.googleapis.com/v1beta/openai/",
		);

		await user.clear(url);
		await user.type(url, "https://meu-proxy.test/v1");
		await chooseOption(user, dialog, "Tipo de provedor", "Ollama (local)");
		expect(url).toHaveValue("https://meu-proxy.test/v1");
	});

	it("leva o erro de validação do backend ao campo e abre Avançado", async () => {
		openAIModelsPage(
			withList({
				[CREATE_AI_PROVIDER_ROUTE]: () =>
					errorResponse(400, "VALIDATION", "Dados inválidos.", {
						base_url: ["Informe uma URL válida."],
						timeout_seconds: [
							"Certifique-se de que este valor seja menor ou igual a 600.",
						],
					}),
			}),
		);
		const { user, dialog } = await openCreateDialog();

		await chooseOption(user, dialog, "Tipo de provedor", "Outro compatível");
		await user.type(within(dialog).getByLabelText("Nome"), "Proxy");
		await user.type(within(dialog).getByLabelText("URL da API"), "proxy");
		await user.type(within(dialog).getByLabelText("Chave da API"), "k-123456");
		await user.type(within(dialog).getByLabelText("Modelo"), "m1");
		await user.click(within(dialog).getByRole("button", { name: "Avançado" }));
		const timeout = within(dialog).getByLabelText("Tempo limite (segundos)");
		await user.clear(timeout);
		await user.type(timeout, "900");
		// Fecha de novo: o erro do backend tem de reabrir a seção.
		await user.click(within(dialog).getByRole("button", { name: "Avançado" }));
		await user.click(within(dialog).getByRole("button", { name: "Cadastrar" }));

		const url = within(dialog).getByLabelText("URL da API");
		await waitFor(() => expect(url).toHaveAttribute("aria-invalid", "true"));
		expect(url).toHaveAccessibleDescription(/Informe uma URL válida\./);
		expect(
			await within(dialog).findByLabelText("Tempo limite (segundos)"),
		).toHaveAccessibleDescription(
			"Certifique-se de que este valor seja menor ou igual a 600.",
		);
		expect(
			within(dialog).getByRole("button", { name: "Avançado" }),
		).toHaveAttribute("aria-expanded", "true");
	});

	it("validação local de campo avançado também abre a seção", async () => {
		openAIModelsPage(withList());
		const { user, dialog } = await openCreateDialog();

		await user.click(within(dialog).getByRole("button", { name: "Avançado" }));
		await user.type(
			within(dialog).getByLabelText(
				"Preço de entrada (US$ por 1 milhão de tokens)",
			),
			"abc",
		);
		await user.click(within(dialog).getByRole("button", { name: "Avançado" }));
		await user.click(within(dialog).getByRole("button", { name: "Cadastrar" }));

		expect(
			await within(dialog).findByText("Informe um valor como 0,15."),
		).toBeVisible();
	});

	it("erro que não é de campo vai para o alerta do formulário", async () => {
		openAIModelsPage(
			withList({
				[CREATE_AI_PROVIDER_ROUTE]: () =>
					errorResponse(500, "INTERNAL_ERROR", "Erro interno do servidor."),
			}),
		);
		const { user, dialog } = await openCreateDialog();

		await chooseOption(user, dialog, "Tipo de provedor", "Qwen");
		await user.type(within(dialog).getByLabelText("Nome"), "Qwen");
		await user.type(within(dialog).getByLabelText("Chave da API"), "sk-123456");
		await user.type(within(dialog).getByLabelText("Modelo"), "qwen-plus");
		await user.click(within(dialog).getByRole("button", { name: "Cadastrar" }));

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(
			"Erro interno do servidor.",
		);
	});

	it("falha de rede no cadastro vira alerta do formulário, sem detalhe técnico", async () => {
		openAIModelsPage(
			withList({
				[CREATE_AI_PROVIDER_ROUTE]: () => {
					throw new TypeError("Failed to fetch");
				},
			}),
		);
		const { user, dialog } = await openCreateDialog();

		await chooseOption(user, dialog, "Tipo de provedor", "Qwen");
		await user.type(within(dialog).getByLabelText("Nome"), "Qwen");
		await user.type(within(dialog).getByLabelText("Chave da API"), "sk-123456");
		await user.type(within(dialog).getByLabelText("Modelo"), "qwen-plus");
		await user.click(within(dialog).getByRole("button", { name: "Cadastrar" }));

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(
			"Não foi possível concluir a operação. Verifique sua conexão e tente novamente.",
		);
	});

	it("Esc fecha o diálogo sem enviar", async () => {
		const { fetchMock } = openAIModelsPage(withList());
		const { user } = await openCreateDialog();

		await user.keyboard("{Escape}");

		await waitFor(() =>
			expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
		);
		expect(requestsTo(fetchMock, CREATE_AI_PROVIDER_ROUTE)).toHaveLength(0);
	});

	it("mostra e esconde a chave digitada", async () => {
		openAIModelsPage(withList());
		const { user, dialog } = await openCreateDialog();
		const key = within(dialog).getByLabelText("Chave da API");
		const toggle = within(dialog).getByRole("button", {
			name: "Mostrar chave",
		});

		expect(key).toHaveAttribute("type", "password");
		await user.click(toggle);
		expect(key).toHaveAttribute("type", "text");
		expect(toggle).toHaveAttribute("aria-pressed", "true");
		await user.click(toggle);
		expect(key).toHaveAttribute("type", "password");
	});
});

describe("Modelo de IA — editar modelo de IA", () => {
	it("salva sem trocar a chave: o PATCH vai sem api_key", async () => {
		const { fetchMock } = openAIModelsPage(
			withList({
				[UPDATE_GROQ]: ({ body }) =>
					jsonResponse(200, { ...GROQ_PROVIDER, ...(body as object) }),
			}),
		);
		const { user, dialog } = await openEditDialog();

		expect(
			within(dialog).getByLabelText("Chave da API"),
		).toHaveAccessibleDescription(
			"Deixe em branco para manter a chave atual (terminada em 9f2a).",
		);
		const name = within(dialog).getByLabelText("Nome");
		await user.clear(name);
		await user.type(name, "Groq turbo");
		await user.click(within(dialog).getByRole("button", { name: "Avançado" }));
		await user.click(
			within(dialog).getByRole("switch", { name: "Resposta em JSON" }),
		);
		await user.type(
			within(dialog).getByLabelText(
				"Preço de saída (US$ por 1 milhão de tokens)",
			),
			"0,15",
		);
		await user.click(
			within(dialog).getByRole("button", { name: "Salvar alterações" }),
		);

		expect(
			await screen.findByText("Modelo Groq turbo atualizado."),
		).toBeInTheDocument();
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		const [request] = requestsTo(fetchMock, UPDATE_GROQ);
		expect(request.body).not.toHaveProperty("api_key");
		expect(request.body).toMatchObject({
			name: "Groq turbo",
			json_mode: false,
			price_output_per_million: "0.15",
			price_input_per_million: null,
		});
	});

	it("envia a chave nova quando ela é digitada", async () => {
		const { fetchMock } = openAIModelsPage(
			withList({ [UPDATE_GROQ]: () => jsonResponse(200, GROQ_PROVIDER) }),
		);
		const { user, dialog } = await openEditDialog();

		await user.type(within(dialog).getByLabelText("Chave da API"), "gsk-nova");
		await user.click(
			within(dialog).getByRole("button", { name: "Salvar alterações" }),
		);

		await waitFor(() =>
			expect(requestsTo(fetchMock, UPDATE_GROQ)).toHaveLength(1),
		);
		expect(requestsTo(fetchMock, UPDATE_GROQ)[0].body).toMatchObject({
			api_key: "gsk-nova",
		});
	});

	it("abre a edição pelo cartão do modelo em uso e avisa da chave ilegível", async () => {
		openAIModelsPage(
			withList(
				{
					[modelsRoute(BROKEN_KEY_PROVIDER.id)]: () =>
						jsonResponse(200, { models: [] }),
				},
				[{ ...BROKEN_KEY_PROVIDER, is_active: true }],
			),
		);
		const user = userEvent.setup();

		await user.click(
			within(await screen.findByRole("article", { name: "Em uso" })).getByRole(
				"button",
				{ name: "Editar Ollama local" },
			),
		);
		const dialog = await screen.findByRole("dialog", {
			name: "Editar modelo de IA",
		});
		expect(
			within(dialog).getByText(
				"A chave salva está ilegível. Informe a chave de novo.",
			),
		).toBeInTheDocument();
		// Lista vazia: fica o campo livre, com a explicação.
		expect(
			await within(dialog).findByText(
				"O provedor não informou modelos. Digite o nome do modelo.",
			),
		).toBeInTheDocument();
		expect(within(dialog).getByLabelText("Modelo")).toHaveValue("llama3");
	});

	it("escolhe o modelo da lista ou digita outro no campo livre", async () => {
		const { fetchMock } = openAIModelsPage(
			withList({ [UPDATE_GROQ]: () => jsonResponse(200, GROQ_PROVIDER) }),
		);
		const { user, dialog } = await openEditDialog();

		await user.click(
			await within(dialog).findByRole("combobox", { name: "Modelo" }),
		);
		const options = await screen.findAllByRole("option");
		expect(options.map((option) => option.textContent)).toEqual([
			"llama-3.3-70b",
			"mixtral-8x7b",
			"Outro modelo…",
		]);
		await user.click(screen.getByRole("option", { name: "mixtral-8x7b" }));
		expect(
			within(dialog).queryByLabelText("Nome do modelo"),
		).not.toBeInTheDocument();

		await chooseOption(user, dialog, "Modelo", "Outro modelo…");
		const custom = within(dialog).getByLabelText("Nome do modelo");
		expect(custom).toHaveValue("mixtral-8x7b");
		await user.clear(custom);
		await user.type(custom, "llama-guard");
		await user.click(
			within(dialog).getByRole("button", { name: "Salvar alterações" }),
		);

		await waitFor(() =>
			expect(requestsTo(fetchMock, UPDATE_GROQ)).toHaveLength(1),
		);
		expect(requestsTo(fetchMock, UPDATE_GROQ)[0].body).toMatchObject({
			model: "llama-guard",
		});
	});

	it("modelo salvo fora da lista abre no campo livre; voltar à lista o esconde", async () => {
		openAIModelsPage(
			withList({}, [ACTIVE_PROVIDER, { ...GROQ_PROVIDER, model: "custom-1" }]),
		);
		const { user, dialog } = await openEditDialog();

		expect(
			await within(dialog).findByRole("combobox", { name: "Modelo" }),
		).toHaveTextContent("Outro modelo…");
		expect(within(dialog).getByLabelText("Nome do modelo")).toHaveValue(
			"custom-1",
		);

		await chooseOption(user, dialog, "Modelo", "llama-3.3-70b");
		expect(
			within(dialog).queryByLabelText("Nome do modelo"),
		).not.toBeInTheDocument();
	});

	it("enquanto lista os modelos, o select fica desabilitado; em erro, sobra o campo livre", async () => {
		const pendingModels = deferredResponse();
		openAIModelsPage(
			withList({
				[modelsRoute(GROQ_PROVIDER.id)]: () => pendingModels.promise,
			}),
		);
		const { dialog } = await openEditDialog();

		const loading = within(dialog).getByRole("combobox", { name: "Modelo" });
		expect(loading).toBeDisabled();
		expect(loading).toHaveTextContent("Carregando modelos…");

		pendingModels.resolve(
			errorResponse(
				400,
				"VALIDATION",
				"Não foi possível usar o provedor de IA: chave inválida.",
			),
		);

		const input = await within(dialog).findByRole("textbox", {
			name: "Modelo",
		});
		expect(input).toHaveValue("llama-3.3-70b");
		expect(input).toHaveAccessibleDescription(
			"Não foi possível usar o provedor de IA: chave inválida. Digite o nome do modelo.",
		);
	});

	it("leva o erro do backend no modelo ao select", async () => {
		openAIModelsPage(
			withList({
				[UPDATE_GROQ]: () =>
					errorResponse(400, "VALIDATION", "Dados inválidos.", {
						model: ["Modelo indisponível."],
					}),
			}),
		);
		const { user, dialog } = await openEditDialog();

		await within(dialog).findByRole("combobox", { name: "Modelo" });
		await user.click(
			within(dialog).getByRole("button", { name: "Salvar alterações" }),
		);

		const select = within(dialog).getByRole("combobox", { name: "Modelo" });
		await waitFor(() => expect(select).toHaveAttribute("aria-invalid", "true"));
		expect(select).toHaveAccessibleDescription("Modelo indisponível.");
	});
});

describe("Modelo de IA — testar conexão", () => {
	it("anuncia o resultado e desabilita o botão durante o teste", async () => {
		const pendingTest = deferredResponse();
		openAIModelsPage(
			withList({ [testRoute(GROQ_PROVIDER.id)]: () => pendingTest.promise }),
		);
		const { user, dialog } = await openEditDialog();

		await user.click(
			within(dialog).getByRole("button", { name: "Testar conexão" }),
		);
		expect(
			within(dialog).getByRole("button", { name: "Testando…" }),
		).toBeDisabled();

		pendingTest.resolve(
			jsonResponse(200, {
				model: "llama-3.3-70b",
				latency_ms: 1820,
				input_tokens: 12,
				output_tokens: 3,
			}),
		);

		await waitFor(() =>
			expect(
				within(dialog)
					.getAllByRole("status")
					.some((region) =>
						region.textContent?.includes(
							"Conexão ok: llama-3.3-70b respondeu em 1.820 ms (12 tokens de entrada, 3 de saída).",
						),
					),
			).toBe(true),
		);
		expect(
			within(dialog).getByRole("button", { name: "Testar conexão" }),
		).toBeEnabled();
	});

	it.each([
		[
			"recusa do provedor (400)",
			errorResponse(
				400,
				"VALIDATION",
				"Não foi possível usar o provedor de IA: chave inválida.",
			),
			"Não foi possível usar o provedor de IA: chave inválida.",
		],
		[
			"provedor fora do ar (503)",
			errorResponse(
				503,
				"INTERNAL_ERROR",
				"O provedor de IA não respondeu a tempo ou está indisponível. Tente novamente em instantes.",
			),
			"O provedor de IA não respondeu a tempo ou está indisponível. Tente novamente em instantes.",
		],
	])("mostra em alerta a %s", async (_case, response, message) => {
		openAIModelsPage(
			withList({ [testRoute(GROQ_PROVIDER.id)]: () => response.clone() }),
		);
		const { user, dialog } = await openEditDialog();

		await user.click(
			within(dialog).getByRole("button", { name: "Testar conexão" }),
		);

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(message);
		// Não é erro de campo: nenhum campo marcado como inválido.
		expect(within(dialog).getByLabelText("Nome")).toHaveAttribute(
			"aria-invalid",
			"false",
		);
	});

	it("com alteração pendente, salva e depois testa, sem fechar o diálogo", async () => {
		const calls: string[] = [];
		const pendingSave = deferredResponse();
		const { fetchMock } = openAIModelsPage(
			withList({
				[UPDATE_GROQ]: () => {
					calls.push("patch");
					return pendingSave.promise;
				},
				[testRoute(GROQ_PROVIDER.id)]: () => {
					calls.push("test");
					return jsonResponse(200, {
						model: "llama-3.3-70b",
						latency_ms: 500,
						input_tokens: 1,
						output_tokens: 1,
					});
				},
			}),
		);
		const { user, dialog } = await openEditDialog();

		await user.type(within(dialog).getByLabelText("Chave da API"), "gsk-nova");
		await user.click(
			within(dialog).getByRole("button", { name: "Salvar e testar" }),
		);
		// O botão do teste e o de salvar indicam o envio e ficam desabilitados.
		const saving = await within(dialog).findAllByRole("button", {
			name: "Salvando…",
		});
		expect(saving).toHaveLength(2);
		for (const button of saving) {
			expect(button).toBeDisabled();
		}
		// Salvando, o diálogo não fecha: fechar esconderia o resultado.
		await user.keyboard("{Escape}");
		expect(screen.getByRole("dialog")).toBe(dialog);
		pendingSave.resolve(jsonResponse(200, GROQ_PROVIDER));

		expect(
			await within(dialog).findByText(/Conexão ok: llama-3.3-70b/),
		).toBeInTheDocument();
		expect(calls).toEqual(["patch", "test"]);
		expect(requestsTo(fetchMock, UPDATE_GROQ)[0].body).toMatchObject({
			api_key: "gsk-nova",
		});
		// Salvo, o formulário volta a estar limpo: o botão volta a só testar.
		expect(
			within(dialog).getByRole("button", { name: "Testar conexão" }),
		).toBeEnabled();
		expect(within(dialog).getByLabelText("Chave da API")).toHaveValue("");
		expect(screen.getByRole("dialog")).toBe(dialog);
	});

	it("salvar e testar com erro de validação não testa", async () => {
		const { fetchMock } = openAIModelsPage(withList());
		const { user, dialog } = await openEditDialog();

		await user.clear(within(dialog).getByLabelText("Nome"));
		await user.click(
			within(dialog).getByRole("button", { name: "Salvar e testar" }),
		);

		expect(await within(dialog).findByText("Informe o nome.")).toBeVisible();
		expect(requestsTo(fetchMock, UPDATE_GROQ)).toHaveLength(0);
		expect(requestsTo(fetchMock, testRoute(GROQ_PROVIDER.id))).toHaveLength(0);
	});

	it("salvar e testar leva o erro do backend ao campo", async () => {
		const { fetchMock } = openAIModelsPage(
			withList({
				[UPDATE_GROQ]: () =>
					errorResponse(400, "VALIDATION", "Dados inválidos.", {
						name: ["Já existe um modelo com este nome."],
					}),
			}),
		);
		const { user, dialog } = await openEditDialog();

		await user.type(within(dialog).getByLabelText("Nome"), "!");
		await user.click(
			within(dialog).getByRole("button", { name: "Salvar e testar" }),
		);

		expect(
			await within(dialog).findByText("Já existe um modelo com este nome."),
		).toBeVisible();
		expect(requestsTo(fetchMock, testRoute(GROQ_PROVIDER.id))).toHaveLength(0);
	});
});
