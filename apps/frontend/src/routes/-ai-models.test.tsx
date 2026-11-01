import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
	ACTIVE_PROVIDER,
	AI_PROVIDERS_ROUTE,
	activateRoute,
	aiProviderRoute,
	BROKEN_KEY_PROVIDER,
	GROQ_PROVIDER,
	providerPage,
	SHORT_KEY_PROVIDER,
} from "#/test/ai-provider-fixtures";
import {
	deferredResponse,
	errorResponse,
	jsonResponse,
	requestsTo,
} from "#/test/http";
import {
	aiModelsMain,
	openAIModelsPage,
	providerRow,
} from "#/test/open-ai-models-page";

vi.mock("@tanstack/react-devtools", () => ({ TanStackDevtools: () => null }));

const PROVIDERS = providerPage([
	ACTIVE_PROVIDER,
	GROQ_PROVIDER,
	SHORT_KEY_PROVIDER,
	BROKEN_KEY_PROVIDER,
]);

function listOf(page = PROVIDERS) {
	return { [AI_PROVIDERS_ROUTE]: () => jsonResponse(200, page) };
}

function activeCard() {
	return screen.findByRole("article", { name: "Em uso" });
}

describe("rota /settings (Configurações, seção Modelo de IA)", () => {
	it("mostra a seção Modelo de IA com o aviso de impacto no aplicativo", async () => {
		openAIModelsPage(listOf());

		const main = await aiModelsMain();
		expect(
			within(main).getByRole("heading", { level: 1, name: "Configurações" }),
		).toBeInTheDocument();
		expect(
			within(main).getByRole("heading", { level: 2, name: "Modelo de IA" }),
		).toBeInTheDocument();
		expect(
			within(main).getByText(
				"Atenção: as alterações nesta seção podem mudar o uso do aplicativo para todos os professores.",
			),
		).toBeInTheDocument();
		expect(
			within(main).getByText(/faz a geração de planos falhar para todos/),
		).toBeInTheDocument();
	});

	it("mostra o provedor em uso com tipo, modelo e chave mascarada", async () => {
		openAIModelsPage(listOf());

		const card = await activeCard();
		expect(
			within(card).getByText("Qwen produção", { selector: "p" }),
		).toBeInTheDocument();
		expect(within(card).getByText("Qwen")).toBeInTheDocument();
		expect(within(card).getByText("qwen-plus")).toBeInTheDocument();
		expect(within(card).getByText("••••1234")).toBeInTheDocument();
		expect(within(card).getByText("terminada em 1234")).toBeInTheDocument();
		expect(
			within(card).getByRole("button", { name: "Editar Qwen produção" }),
		).toBeInTheDocument();
	});

	it("lista os cadastrados com as ações de cada um, sem ativar nem excluir o que está em uso", async () => {
		const { fetchMock } = openAIModelsPage(listOf());

		const table = await screen.findByRole("table", {
			name: "Modelos cadastrados",
		});
		expect(
			within(table)
				.getAllByRole("columnheader")
				.map((header) => header.textContent),
		).toEqual(["Nome", "Tipo", "Modelo", "Chave", "Status", "Ações"]);

		const groqRow = await providerRow("Groq rápido");
		expect(within(groqRow).getByText("Groq")).toBeInTheDocument();
		expect(within(groqRow).getByText("Inativo")).toBeInTheDocument();
		expect(within(groqRow).getByText("••••9f2a")).toBeInTheDocument();
		for (const name of [
			"Ativar Groq rápido",
			"Editar Groq rápido",
			"Excluir Groq rápido",
		]) {
			expect(within(groqRow).getByRole("button", { name })).toBeEnabled();
		}

		const activeRow = await providerRow("Qwen produção");
		expect(within(activeRow).getByText("Em uso")).toBeInTheDocument();
		expect(
			within(activeRow).queryByRole("button", { name: /Ativar|Excluir/ }),
		).not.toBeInTheDocument();

		// Chave curta não mostra caracteres; chave ilegível pede recadastro.
		const shortRow = await providerRow("OpenAI teste");
		expect(within(shortRow).getByText("••••")).toBeInTheDocument();
		expect(
			within(shortRow).getByText("chave curta, oculta"),
		).toBeInTheDocument();
		const brokenRow = await providerRow("Ollama local");
		expect(
			within(brokenRow).getByText("Chave ilegível, cadastre de novo"),
		).toBeInTheDocument();

		// Cartão e tabela leem a mesma primeira página: uma requisição só.
		const requests = requestsTo(fetchMock, AI_PROVIDERS_ROUTE);
		expect(requests).toHaveLength(1);
		expect(requests[0].url.searchParams.get("page")).toBe("1");
		expect(requests[0].url.searchParams.get("page_size")).toBe("20");
	});

	it("sem provedor ativo, o cartão diz para ativar um dos cadastrados", async () => {
		openAIModelsPage(listOf(providerPage([GROQ_PROVIDER])));

		expect(
			within(await activeCard()).getByText(
				"Nenhum modelo em uso. Ative um dos modelos abaixo.",
			),
		).toBeInTheDocument();
	});

	it("sem provedor cadastrado, diz que não há modelo e como cadastrar", async () => {
		openAIModelsPage(listOf(providerPage([])));

		const block = await aiModelsMain();
		expect(
			await within(block).findByText(/Nenhum modelo de IA configurado\./),
		).toBeInTheDocument();
		expect(within(block).queryByRole("table")).not.toBeInTheDocument();
		expect(within(block).queryByRole("article")).not.toBeInTheDocument();
		expect(
			within(block).getByRole("button", { name: "Adicionar modelo" }),
		).toBeInTheDocument();
	});

	it("enquanto carrega, mostra o skeleton do cartão", async () => {
		const pendingList = deferredResponse();
		openAIModelsPage({ [AI_PROVIDERS_ROUTE]: () => pendingList.promise });

		const block = await aiModelsMain();
		expect(
			await within(block).findByText("Carregando modelos de IA…"),
		).toBeInTheDocument();
		expect(block.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(3);

		pendingList.resolve(jsonResponse(200, PROVIDERS));

		await activeCard();
		expect(block.querySelector('[data-slot="skeleton"]')).toBeNull();
	});

	it("em erro, mostra a mensagem e busca de novo ao tentar novamente", async () => {
		let attempts = 0;
		const { fetchMock } = openAIModelsPage({
			[AI_PROVIDERS_ROUTE]: () => {
				attempts += 1;
				return attempts === 1
					? errorResponse(403, "FORBIDDEN", "Você não tem permissão.")
					: jsonResponse(200, PROVIDERS);
			},
		});
		const user = userEvent.setup();

		const block = await aiModelsMain();
		expect(await within(block).findByRole("alert")).toHaveTextContent(
			"Você não tem permissão.",
		);

		await user.click(
			within(block).getByRole("button", { name: "Tentar novamente" }),
		);

		await activeCard();
		expect(requestsTo(fetchMock, AI_PROVIDERS_ROUTE)).toHaveLength(2);
	});

	it("pagina pelo servidor e guarda a página na URL", async () => {
		const { fetchMock, router } = openAIModelsPage({
			[AI_PROVIDERS_ROUTE]: ({ url }) =>
				jsonResponse(
					200,
					url.searchParams.get("page") === "2"
						? providerPage([SHORT_KEY_PROVIDER], 21)
						: providerPage([ACTIVE_PROVIDER, GROQ_PROVIDER], 21),
				),
		});
		const user = userEvent.setup();

		await providerRow("Groq rápido");
		await user.click(screen.getByRole("button", { name: "Próxima" }));

		await providerRow("OpenAI teste");
		expect(screen.getByText("Página 2 de 2")).toBeInTheDocument();
		expect(router.state.location.search).toEqual({ page: 2 });
		// O cartão continua lendo o ativo da primeira página.
		expect(within(await activeCard()).getByText("Qwen produção")).toBeVisible();
		const pages = requestsTo(fetchMock, AI_PROVIDERS_ROUTE).map((request) =>
			request.url.searchParams.get("page"),
		);
		expect(pages).toContain("2");
	});
});

describe("Modelo de IA — erro ao trocar de página", () => {
	it("mostra o erro na tabela, mantém o cartão e tenta de novo", async () => {
		let secondPageAttempts = 0;
		openAIModelsPage({
			[AI_PROVIDERS_ROUTE]: ({ url }) => {
				if (url.searchParams.get("page") !== "2") {
					return jsonResponse(200, providerPage([ACTIVE_PROVIDER], 21));
				}
				secondPageAttempts += 1;
				return secondPageAttempts === 1
					? errorResponse(404, "NOT_FOUND", "Página inválida.")
					: jsonResponse(200, providerPage([GROQ_PROVIDER], 21));
			},
		});
		const user = userEvent.setup();

		await activeCard();
		await user.click(screen.getByRole("button", { name: "Próxima" }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Página inválida.",
		);
		expect(await activeCard()).toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Tentar novamente" }));
		expect(await providerRow("Groq rápido")).toBeInTheDocument();
	});
});

describe("Modelo de IA — ativar modelo", () => {
	it("ativa sem confirmação, avisa e atualiza o cartão", async () => {
		let activated = false;
		const pendingActivation = deferredResponse();
		const { fetchMock } = openAIModelsPage({
			[AI_PROVIDERS_ROUTE]: () =>
				jsonResponse(
					200,
					activated
						? providerPage([
								{ ...GROQ_PROVIDER, is_active: true },
								{ ...ACTIVE_PROVIDER, is_active: false },
							])
						: providerPage([ACTIVE_PROVIDER, GROQ_PROVIDER]),
				),
			[activateRoute(GROQ_PROVIDER.id)]: () => pendingActivation.promise,
		});
		const user = userEvent.setup();

		await user.click(
			within(await providerRow("Groq rápido")).getByRole("button", {
				name: "Ativar Groq rápido",
			}),
		);

		const pendingButton = await screen.findByRole("button", {
			name: "Ativando Groq rápido",
		});
		expect(pendingButton).toBeDisabled();
		expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

		activated = true;
		pendingActivation.resolve(
			jsonResponse(200, { ...GROQ_PROVIDER, is_active: true }),
		);

		expect(
			await screen.findByText("Groq rápido agora é o modelo em uso."),
		).toBeInTheDocument();
		await waitFor(async () =>
			expect(within(await activeCard()).getByText("Groq rápido")).toBeVisible(),
		);
		expect(requestsTo(fetchMock, activateRoute(GROQ_PROVIDER.id))).toHaveLength(
			1,
		);
	});

	it("mostra o erro da ativação em alerta", async () => {
		openAIModelsPage({
			...listOf(providerPage([ACTIVE_PROVIDER, GROQ_PROVIDER])),
			[activateRoute(GROQ_PROVIDER.id)]: () =>
				errorResponse(500, "INTERNAL_ERROR", "Erro interno do servidor."),
		});
		const user = userEvent.setup();

		await user.click(
			within(await providerRow("Groq rápido")).getByRole("button", {
				name: "Ativar Groq rápido",
			}),
		);

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Erro interno do servidor.",
		);
	});
});

describe("Modelo de IA — excluir modelo", () => {
	it("pede confirmação com o nome e exclui", async () => {
		let deleted = false;
		const deleteRoute = aiProviderRoute("DELETE", GROQ_PROVIDER.id);
		const { fetchMock } = openAIModelsPage({
			[AI_PROVIDERS_ROUTE]: () =>
				jsonResponse(
					200,
					providerPage(
						deleted ? [ACTIVE_PROVIDER] : [ACTIVE_PROVIDER, GROQ_PROVIDER],
					),
				),
			[deleteRoute]: () => {
				deleted = true;
				return new Response(null, { status: 204 });
			},
		});
		const user = userEvent.setup();

		await user.click(
			within(await providerRow("Groq rápido")).getByRole("button", {
				name: "Excluir Groq rápido",
			}),
		);
		const dialog = await screen.findByRole("alertdialog", {
			name: "Excluir modelo de IA",
		});
		expect(dialog).toHaveTextContent('O modelo "Groq rápido" será excluído.');

		await user.click(within(dialog).getByRole("button", { name: "Excluir" }));

		expect(
			await screen.findByText("Modelo Groq rápido excluído."),
		).toBeInTheDocument();
		await waitFor(() =>
			expect(
				screen.queryByRole("row", { name: /Groq rápido/ }),
			).not.toBeInTheDocument(),
		);
		expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
		expect(requestsTo(fetchMock, deleteRoute)).toHaveLength(1);
	});

	it("mostra no diálogo a recusa de excluir o modelo em uso", async () => {
		openAIModelsPage({
			...listOf(providerPage([ACTIVE_PROVIDER, GROQ_PROVIDER])),
			[aiProviderRoute("DELETE", GROQ_PROVIDER.id)]: () =>
				errorResponse(400, "VALIDATION", "Dados inválidos.", {
					is_active: ["O modelo em uso não pode ser excluído."],
				}),
		});
		const user = userEvent.setup();

		await user.click(
			within(await providerRow("Groq rápido")).getByRole("button", {
				name: "Excluir Groq rápido",
			}),
		);
		const dialog = await screen.findByRole("alertdialog");
		await user.click(within(dialog).getByRole("button", { name: "Excluir" }));

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(
			"O modelo em uso não pode ser excluído.",
		);

		await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
		await waitFor(() =>
			expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
		);
	});
});
