import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
	deferredResponse,
	errorResponse,
	jsonResponse,
	requestsTo,
} from "#/test/http";
import { openAdminPage, type RouteHandlers } from "#/test/open-admin-page";
import {
	CREATE_INSTITUTION_ROUTE,
	INSTITUTIONS_ROUTE,
	institutionRoute,
	pageOf,
	SCHOOL_A,
	SCHOOL_B,
} from "#/test/teacher-fixtures";

vi.mock("@tanstack/react-devtools", () => ({ TanStackDevtools: () => null }));

const TWO_SCHOOLS = pageOf([SCHOOL_A, { ...SCHOOL_B, is_active: false }]);

function openInstitutionsPage(handlers: RouteHandlers, path = "/institutions") {
	return openAdminPage(handlers, path);
}

function listOf(page = TWO_SCHOOLS) {
	return { [INSTITUTIONS_ROUTE]: () => jsonResponse(200, page) };
}

function institutionRow(name: string) {
	return screen.findByRole("row", { name: new RegExp(name) });
}

async function openCreateDialog() {
	const user = userEvent.setup();
	await institutionRow("Escola Aurora");
	await user.click(
		screen.getByRole("button", { name: "Cadastrar instituição" }),
	);
	const dialog = await screen.findByRole("dialog", {
		name: "Cadastrar instituição",
	});
	return { user, dialog };
}

describe("rota /institutions — lista", () => {
	it("mostra o cabeçalho com o botão de cadastro e as instituições", async () => {
		const { fetchMock } = openInstitutionsPage(listOf());

		const main = await screen.findByRole("main");
		expect(
			within(main).getByRole("heading", { level: 1, name: "Instituições" }),
		).toBeInTheDocument();
		const table = await screen.findByRole("table", {
			name: "Lista de instituições",
		});
		expect(
			within(table)
				.getAllByRole("columnheader")
				.map((header) => header.textContent),
		).toEqual(["Nome", "Status", "Criada em", "Ações"]);
		const aurora = await institutionRow("Escola Aurora");
		expect(within(aurora).getByText("Ativa")).toBeInTheDocument();
		expect(within(aurora).getByText("10/01/2026")).toBeInTheDocument();
		for (const name of [
			"Editar Escola Aurora",
			"Desativar Escola Aurora",
			"Excluir Escola Aurora",
		]) {
			expect(within(aurora).getByRole("button", { name })).toBeInTheDocument();
		}
		const boaVista = await institutionRow("Escola Boa Vista");
		expect(within(boaVista).getByText("Inativa")).toBeInTheDocument();
		// Inativa não tem o que desativar: a reativação é pela edição.
		expect(
			within(boaVista).queryByRole("button", {
				name: "Desativar Escola Boa Vista",
			}),
		).not.toBeInTheDocument();
		const [request] = requestsTo(fetchMock, INSTITUTIONS_ROUTE);
		expect(request.url.searchParams.get("page")).toBe("1");
		expect(request.url.searchParams.get("page_size")).toBe("20");
	});

	it("enquanto carrega, avisa e depois mostra a lista", async () => {
		const pendingList = deferredResponse();
		openInstitutionsPage({ [INSTITUTIONS_ROUTE]: () => pendingList.promise });

		expect(
			await screen.findByText("Carregando instituições…"),
		).toBeInTheDocument();

		pendingList.resolve(jsonResponse(200, TWO_SCHOOLS));

		await institutionRow("Escola Aurora");
		expect(screen.queryByText("Carregando instituições…")).toBeNull();
	});

	it("sem instituições, diz o que não existe e como criar", async () => {
		openInstitutionsPage(listOf(pageOf([])));

		expect(
			await screen.findByText(
				'Nenhuma instituição cadastrada ainda. Use "Cadastrar instituição" para criar a primeira.',
			),
		).toBeInTheDocument();
	});

	it("em erro, mostra a mensagem e busca de novo ao tentar novamente", async () => {
		let attempts = 0;
		const { fetchMock } = openInstitutionsPage({
			[INSTITUTIONS_ROUTE]: () => {
				attempts += 1;
				return attempts === 1
					? errorResponse(403, "FORBIDDEN", "Você não tem permissão.")
					: jsonResponse(200, TWO_SCHOOLS);
			},
		});
		const user = userEvent.setup();

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Você não tem permissão.",
		);
		await user.click(screen.getByRole("button", { name: "Tentar novamente" }));

		await institutionRow("Escola Aurora");
		expect(requestsTo(fetchMock, INSTITUTIONS_ROUTE)).toHaveLength(2);
	});

	it("pagina pelo servidor e guarda a página na URL", async () => {
		const { fetchMock, router } = openInstitutionsPage({
			[INSTITUTIONS_ROUTE]: ({ url }) =>
				jsonResponse(
					200,
					url.searchParams.get("page") === "2"
						? pageOf([SCHOOL_B], 21)
						: pageOf([SCHOOL_A], 21),
				),
		});
		const user = userEvent.setup();

		await institutionRow("Escola Aurora");
		await user.click(screen.getByRole("button", { name: "Próxima" }));

		await institutionRow("Escola Boa Vista");
		expect(router.state.location.search).toEqual({ page: 2 });
		expect(
			requestsTo(fetchMock, INSTITUTIONS_ROUTE).map(({ url }) =>
				url.searchParams.get("page"),
			),
		).toEqual(["1", "2"]);
	});

	it("page inválida na URL cai na primeira página", async () => {
		const { fetchMock } = openInstitutionsPage(
			listOf(),
			"/institutions?page=abc",
		);

		await institutionRow("Escola Aurora");
		expect(
			requestsTo(fetchMock, INSTITUTIONS_ROUTE)[0].url.searchParams.get("page"),
		).toBe("1");
	});
});

describe("rota /institutions — cadastrar", () => {
	it("valida o nome no cliente sem chamar o backend", async () => {
		const { fetchMock } = openInstitutionsPage(listOf());
		const { user, dialog } = await openCreateDialog();

		await user.click(within(dialog).getByRole("button", { name: "Cadastrar" }));

		expect(
			await within(dialog).findByText("Informe o nome da instituição."),
		).toBeVisible();
		expect(requestsTo(fetchMock, CREATE_INSTITUTION_ROUTE)).toHaveLength(0);
	});

	it("trava o envio enquanto salva, fecha o diálogo e mostra a lista atualizada", async () => {
		const pendingCreate = deferredResponse();
		const created = { ...SCHOOL_A, id: "new-id", name: "Escola Cedro" };
		let saved = false;
		const { fetchMock } = openInstitutionsPage({
			[INSTITUTIONS_ROUTE]: () =>
				jsonResponse(200, saved ? pageOf([SCHOOL_A, created]) : TWO_SCHOOLS),
			[CREATE_INSTITUTION_ROUTE]: () => pendingCreate.promise,
		});
		const { user, dialog } = await openCreateDialog();

		await user.type(
			within(dialog).getByLabelText("Nome da instituição"),
			"Escola Cedro",
		);
		await user.click(within(dialog).getByRole("button", { name: "Cadastrar" }));

		expect(
			await within(dialog).findByRole("button", { name: "Cadastrando…" }),
		).toBeDisabled();
		// Esc não fecha no meio do envio: o resultado ficaria sem ser visto.
		await user.keyboard("{Escape}");
		expect(dialog).toBeInTheDocument();

		saved = true;
		pendingCreate.resolve(jsonResponse(201, created));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(await institutionRow("Escola Cedro")).toBeInTheDocument();
		expect(
			screen.getByText("Instituição Escola Cedro cadastrada."),
		).toBeInTheDocument();
		expect(requestsTo(fetchMock, CREATE_INSTITUTION_ROUTE)[0].body).toEqual({
			name: "Escola Cedro",
		});
	});

	it("leva o erro de details do backend para o campo", async () => {
		openInstitutionsPage({
			...listOf(),
			[CREATE_INSTITUTION_ROUTE]: () =>
				errorResponse(400, "VALIDATION", "Dados inválidos.", {
					name: [
						"Certifique-se de que este campo não tenha mais de 200 caracteres.",
					],
				}),
		});
		const { user, dialog } = await openCreateDialog();

		await user.type(
			within(dialog).getByLabelText("Nome da instituição"),
			"Escola",
		);
		await user.click(within(dialog).getByRole("button", { name: "Cadastrar" }));

		expect(
			await within(dialog).findByText(
				"Certifique-se de que este campo não tenha mais de 200 caracteres.",
			),
		).toBeVisible();
		expect(
			within(dialog).getByLabelText("Nome da instituição"),
		).toHaveAttribute("aria-invalid", "true");
	});

	it("o botão Fechar encerra o cadastro sem chamar o backend", async () => {
		const { fetchMock } = openInstitutionsPage(listOf());
		const { user, dialog } = await openCreateDialog();

		await user.click(within(dialog).getByRole("button", { name: "Fechar" }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, CREATE_INSTITUTION_ROUTE)).toHaveLength(0);
	});

	it("cancelar fecha sem chamar o backend", async () => {
		const { fetchMock } = openInstitutionsPage(listOf());
		const { user, dialog } = await openCreateDialog();

		await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, CREATE_INSTITUTION_ROUTE)).toHaveLength(0);
	});
});

async function openRowDialog(action: string, name: string, title: string) {
	const user = userEvent.setup();
	const row = await institutionRow(name);
	await user.click(
		within(row).getByRole("button", { name: `${action} ${name}` }),
	);
	const dialog = await screen.findByRole(
		action === "Editar" ? "dialog" : "alertdialog",
		{ name: title },
	);
	return { user, dialog };
}

const UPDATE_A = `PATCH ${institutionRoute(SCHOOL_A.id)}`;
const DELETE_A = `DELETE ${institutionRoute(SCHOOL_A.id)}`;

describe("rota /institutions — editar", () => {
	it("salva nome e status e mostra a lista atualizada", async () => {
		let saved = false;
		const { fetchMock } = openInstitutionsPage({
			[INSTITUTIONS_ROUTE]: () =>
				jsonResponse(
					200,
					saved
						? pageOf([
								{ ...SCHOOL_A, name: "Escola Aurora Sul", is_active: false },
							])
						: TWO_SCHOOLS,
				),
			[UPDATE_A]: () => {
				saved = true;
				return jsonResponse(200, { ...SCHOOL_A, name: "Escola Aurora Sul" });
			},
		});
		const { user, dialog } = await openRowDialog(
			"Editar",
			"Escola Aurora",
			"Editar instituição",
		);

		const nameInput = within(dialog).getByLabelText("Nome da instituição");
		expect(nameInput).toHaveValue("Escola Aurora");
		await user.clear(nameInput);
		await user.type(nameInput, "Escola Aurora Sul");
		await user.click(within(dialog).getByRole("combobox", { name: "Status" }));
		await user.click(await screen.findByRole("option", { name: "Inativa" }));
		await user.click(
			within(dialog).getByRole("button", { name: "Salvar alterações" }),
		);

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(
			screen.getByText("Instituição Escola Aurora Sul atualizada."),
		).toBeInTheDocument();
		expect(requestsTo(fetchMock, UPDATE_A)[0].body).toEqual({
			name: "Escola Aurora Sul",
			is_active: false,
		});
		expect(
			within(await institutionRow("Escola Aurora Sul")).getByText("Inativa"),
		).toBeInTheDocument();
	});

	it("reativa uma instituição inativa pela edição", async () => {
		const route = `PATCH ${institutionRoute(SCHOOL_B.id)}`;
		const { fetchMock } = openInstitutionsPage({
			...listOf(),
			[route]: () => jsonResponse(200, SCHOOL_B),
		});
		const { user, dialog } = await openRowDialog(
			"Editar",
			"Escola Boa Vista",
			"Editar instituição",
		);

		await user.click(within(dialog).getByRole("combobox", { name: "Status" }));
		await user.click(await screen.findByRole("option", { name: "Ativa" }));
		await user.click(
			within(dialog).getByRole("button", { name: "Salvar alterações" }),
		);

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, route)[0].body).toEqual({
			name: "Escola Boa Vista",
			is_active: true,
		});
	});

	it("valida o nome no cliente e leva o erro do backend para o campo", async () => {
		const { fetchMock } = openInstitutionsPage({
			...listOf(),
			[UPDATE_A]: () =>
				errorResponse(400, "VALIDATION", "Dados inválidos.", {
					name: ["Nome muito longo."],
				}),
		});
		const { user, dialog } = await openRowDialog(
			"Editar",
			"Escola Aurora",
			"Editar instituição",
		);
		const nameInput = within(dialog).getByLabelText("Nome da instituição");

		await user.clear(nameInput);
		await user.click(
			within(dialog).getByRole("button", { name: "Salvar alterações" }),
		);
		expect(
			await within(dialog).findByText("Informe o nome da instituição."),
		).toBeVisible();
		expect(requestsTo(fetchMock, UPDATE_A)).toHaveLength(0);

		await user.type(nameInput, "Escola");
		await user.click(
			within(dialog).getByRole("button", { name: "Salvar alterações" }),
		);
		expect(await within(dialog).findByText("Nome muito longo.")).toBeVisible();
		expect(nameInput).toHaveAttribute("aria-invalid", "true");
	});

	it("o botão Fechar encerra a edição sem chamar o backend", async () => {
		const { fetchMock } = openInstitutionsPage(listOf());
		const { user, dialog } = await openRowDialog(
			"Editar",
			"Escola Aurora",
			"Editar instituição",
		);

		await user.click(within(dialog).getByRole("button", { name: "Fechar" }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, UPDATE_A)).toHaveLength(0);
	});
});

describe("rota /institutions — desativar", () => {
	it("pede confirmação, envia is_active false e mostra a confirmação", async () => {
		const pendingUpdate = deferredResponse();
		const { fetchMock } = openInstitutionsPage({
			...listOf(),
			[UPDATE_A]: () => pendingUpdate.promise,
		});
		const { user, dialog } = await openRowDialog(
			"Desativar",
			"Escola Aurora",
			"Desativar instituição",
		);

		expect(dialog).toHaveTextContent(
			"Os professores já vinculados continuam usando o app.",
		);
		await user.click(within(dialog).getByRole("button", { name: "Desativar" }));
		expect(
			await within(dialog).findByRole("button", { name: "Desativando…" }),
		).toBeDisabled();

		pendingUpdate.resolve(jsonResponse(200, { ...SCHOOL_A, is_active: false }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(
			screen.getByText("Instituição Escola Aurora desativada."),
		).toBeInTheDocument();
		expect(requestsTo(fetchMock, UPDATE_A)[0].body).toEqual({
			is_active: false,
		});
	});

	it("em erro, mantém a confirmação aberta com a mensagem do backend", async () => {
		openInstitutionsPage({
			...listOf(),
			[UPDATE_A]: () =>
				errorResponse(404, "NOT_FOUND", "Recurso não encontrado."),
		});
		const { user, dialog } = await openRowDialog(
			"Desativar",
			"Escola Aurora",
			"Desativar instituição",
		);

		await user.click(within(dialog).getByRole("button", { name: "Desativar" }));

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(
			"Recurso não encontrado.",
		);
	});
});

describe("rota /institutions — excluir", () => {
	it("pede confirmação, exclui e tira a instituição da lista", async () => {
		let deleted = false;
		const { fetchMock } = openInstitutionsPage({
			[INSTITUTIONS_ROUTE]: () =>
				jsonResponse(200, deleted ? pageOf([SCHOOL_B]) : TWO_SCHOOLS),
			[DELETE_A]: () => {
				deleted = true;
				return new Response(null, { status: 204 });
			},
		});
		const { user, dialog } = await openRowDialog(
			"Excluir",
			"Escola Aurora",
			"Excluir instituição",
		);

		expect(dialog).toHaveTextContent("Esta ação não pode ser desfeita.");
		await user.click(within(dialog).getByRole("button", { name: "Excluir" }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(
			screen.getByText("Instituição Escola Aurora excluída."),
		).toBeInTheDocument();
		await waitFor(() =>
			expect(
				screen.queryByRole("row", { name: /Escola Aurora/ }),
			).not.toBeInTheDocument(),
		);
		expect(requestsTo(fetchMock, DELETE_A)).toHaveLength(1);
	});

	it("com professores vinculados, mostra a recusa do backend e não fecha", async () => {
		openInstitutionsPage({
			...listOf(),
			[DELETE_A]: () =>
				errorResponse(400, "VALIDATION", "Dados inválidos.", {
					memberships: [
						"Instituição com professores vinculados não pode ser excluída. Desative-a.",
					],
				}),
		});
		const { user, dialog } = await openRowDialog(
			"Excluir",
			"Escola Aurora",
			"Excluir instituição",
		);

		await user.click(within(dialog).getByRole("button", { name: "Excluir" }));

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(
			"Instituição com professores vinculados não pode ser excluída. Desative-a.",
		);
		expect(dialog).toBeInTheDocument();
	});
});
