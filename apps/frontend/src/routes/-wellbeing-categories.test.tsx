import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { WellbeingCategory } from "#/api/wellbeing";
import {
	deferredResponse,
	errorResponse,
	jsonResponse,
	requestsTo,
} from "#/test/http";
import { pageOf } from "#/test/teacher-fixtures";
import {
	CATEGORIES_ROUTE,
	CATEGORY_BREATHING,
	CATEGORY_SLEEP,
	CREATE_CATEGORY_ROUTE,
	categoriesList,
	categoriesTable,
	deleteCategoryRoute,
	MODULES_ROUTE,
	openWellbeingPage,
	updateCategoryRoute,
} from "#/test/wellbeing-fixtures";

vi.mock("@tanstack/react-devtools", () => ({ TanStackDevtools: () => null }));

const NEW_CATEGORY: WellbeingCategory = {
	id: "8a6e0f1c-0000-4000-8000-0000000000c3",
	name: "Movimento",
	position: 0,
	is_active: true,
	created_at: "2026-10-26T12:00:00Z",
	updated_at: "2026-10-26T12:00:00Z",
};

const emptyModules = {
	[MODULES_ROUTE]: () => jsonResponse(200, pageOf([])),
};

describe("rota /wellbeing — categorias", () => {
	it("lista as categorias abaixo do conteúdo, sem paginação", async () => {
		openWellbeingPage({ ...categoriesList, ...emptyModules });

		const table = await categoriesTable();

		expect(within(table).getByText("Sono")).toBeInTheDocument();
		expect(within(table).getByText("Respiração")).toBeInTheDocument();
		expect(
			screen.getByRole("button", { name: "Cadastrar categoria" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("navigation", { name: "Paginação" }),
		).not.toBeInTheDocument();
	});

	it("sem categorias, diz como criar a primeira", async () => {
		openWellbeingPage({
			[CATEGORIES_ROUTE]: () => jsonResponse(200, pageOf([])),
			...emptyModules,
		});

		const table = await categoriesTable();

		expect(table).toHaveTextContent(
			'Nenhuma categoria cadastrada ainda. Use "Cadastrar categoria" para criar a primeira.',
		);
	});

	it("cadastra a categoria, confirma e atualiza a lista", async () => {
		let created = false;
		const { fetchMock } = openWellbeingPage({
			[CATEGORIES_ROUTE]: () =>
				jsonResponse(
					200,
					pageOf(
						created
							? [CATEGORY_SLEEP, CATEGORY_BREATHING, NEW_CATEGORY]
							: [CATEGORY_SLEEP, CATEGORY_BREATHING],
					),
				),
			[CREATE_CATEGORY_ROUTE]: () => {
				created = true;
				return jsonResponse(201, NEW_CATEGORY);
			},
			...emptyModules,
		});
		const user = userEvent.setup();

		await user.click(
			await screen.findByRole("button", { name: "Cadastrar categoria" }),
		);
		const dialog = await screen.findByRole("dialog", {
			name: "Cadastrar categoria",
		});
		await user.type(
			within(dialog).getByLabelText("Nome da categoria"),
			"Movimento",
		);
		await user.click(within(dialog).getByRole("button", { name: "Cadastrar" }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, CREATE_CATEGORY_ROUTE)[0].body).toEqual({
			name: "Movimento",
		});
		expect(
			await screen.findByText("Categoria Movimento cadastrada."),
		).toBeInTheDocument();
		expect(
			within(await categoriesTable()).getByText("Movimento"),
		).toBeInTheDocument();
	});

	it("exige o nome antes de enviar", async () => {
		const { fetchMock } = openWellbeingPage({
			...categoriesList,
			...emptyModules,
		});
		const user = userEvent.setup();

		await user.click(
			await screen.findByRole("button", { name: "Cadastrar categoria" }),
		);
		const dialog = await screen.findByRole("dialog", {
			name: "Cadastrar categoria",
		});
		await user.click(within(dialog).getByRole("button", { name: "Cadastrar" }));

		expect(
			await within(dialog).findByText("Informe o nome da categoria."),
		).toBeInTheDocument();
		expect(requestsTo(fetchMock, CREATE_CATEGORY_ROUTE)).toHaveLength(0);
	});

	it("mostra no campo o nome repetido recusado pelo backend", async () => {
		openWellbeingPage({
			...categoriesList,
			[CREATE_CATEGORY_ROUTE]: () =>
				errorResponse(400, "VALIDATION", "Dados inválidos.", {
					name: ["Já existe uma categoria com este nome."],
				}),
			...emptyModules,
		});
		const user = userEvent.setup();

		await user.click(
			await screen.findByRole("button", { name: "Cadastrar categoria" }),
		);
		const dialog = await screen.findByRole("dialog", {
			name: "Cadastrar categoria",
		});
		await user.type(within(dialog).getByLabelText("Nome da categoria"), "sono");
		await user.click(within(dialog).getByRole("button", { name: "Cadastrar" }));

		expect(
			await within(dialog).findByText("Já existe uma categoria com este nome."),
		).toBeInTheDocument();
		expect(within(dialog).getByLabelText("Nome da categoria")).toHaveAttribute(
			"aria-invalid",
			"true",
		);
	});

	it("exclui a categoria depois da confirmação", async () => {
		let deleted = false;
		const { fetchMock } = openWellbeingPage({
			[CATEGORIES_ROUTE]: () =>
				jsonResponse(
					200,
					pageOf(
						deleted
							? [CATEGORY_BREATHING]
							: [CATEGORY_SLEEP, CATEGORY_BREATHING],
					),
				),
			[deleteCategoryRoute(CATEGORY_SLEEP.id)]: () => {
				deleted = true;
				return new Response(null, { status: 204 });
			},
			...emptyModules,
		});
		const user = userEvent.setup();

		await user.click(
			await screen.findByRole("button", { name: "Excluir Sono" }),
		);
		const dialog = await screen.findByRole("alertdialog", {
			name: "Excluir categoria",
		});
		expect(dialog).toHaveAccessibleDescription(
			'A categoria "Sono" será excluída. Esta ação não pode ser desfeita. Só é possível excluir categoria sem conteúdo vinculado.',
		);
		await user.click(within(dialog).getByRole("button", { name: "Excluir" }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(
			requestsTo(fetchMock, deleteCategoryRoute(CATEGORY_SLEEP.id)),
		).toHaveLength(1);
		expect(
			await screen.findByText("Categoria Sono excluída."),
		).toBeInTheDocument();
		await waitFor(async () =>
			expect(
				within(await categoriesTable()).queryByText("Sono"),
			).not.toBeInTheDocument(),
		);
	});

	it("mostra na confirmação a recusa por conteúdo vinculado", async () => {
		openWellbeingPage({
			...categoriesList,
			[deleteCategoryRoute(CATEGORY_SLEEP.id)]: () =>
				errorResponse(400, "VALIDATION", "Dados inválidos.", {
					modules: [
						"Categoria com módulos vinculados não pode ser excluída. Mova ou exclua os módulos antes.",
					],
				}),
			...emptyModules,
		});
		const user = userEvent.setup();

		await user.click(
			await screen.findByRole("button", { name: "Excluir Sono" }),
		);
		const dialog = await screen.findByRole("alertdialog", {
			name: "Excluir categoria",
		});
		await user.click(within(dialog).getByRole("button", { name: "Excluir" }));

		expect(
			await within(dialog).findByText(
				"Categoria com módulos vinculados não pode ser excluída. Mova ou exclua os módulos antes.",
			),
		).toBeInTheDocument();
	});

	it("cancela o cadastro sem enviar nada", async () => {
		const { fetchMock } = openWellbeingPage({
			...categoriesList,
			...emptyModules,
		});
		const user = userEvent.setup();

		await user.click(
			await screen.findByRole("button", { name: "Cadastrar categoria" }),
		);
		const dialog = await screen.findByRole("dialog", {
			name: "Cadastrar categoria",
		});
		await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, CREATE_CATEGORY_ROUTE)).toHaveLength(0);
	});

	it("fecha o cadastro com Esc, mas não durante o envio", async () => {
		const pendingCreate = deferredResponse();
		openWellbeingPage({
			...categoriesList,
			[CREATE_CATEGORY_ROUTE]: () => pendingCreate.promise,
			...emptyModules,
		});
		const user = userEvent.setup();
		const openDialog = async () => {
			await user.click(
				await screen.findByRole("button", { name: "Cadastrar categoria" }),
			);
			return screen.findByRole("dialog", { name: "Cadastrar categoria" });
		};

		const idleDialog = await openDialog();
		await user.keyboard("{Escape}");
		await waitFor(() => expect(idleDialog).not.toBeInTheDocument());

		const busyDialog = await openDialog();
		await user.type(
			within(busyDialog).getByLabelText("Nome da categoria"),
			"Movimento",
		);
		await user.click(
			within(busyDialog).getByRole("button", { name: "Cadastrar" }),
		);
		await within(busyDialog).findByRole("button", { name: "Cadastrando…" });
		await user.keyboard("{Escape}");

		expect(busyDialog).toBeInTheDocument();
		pendingCreate.resolve(jsonResponse(201, NEW_CATEGORY));
		await waitFor(() => expect(busyDialog).not.toBeInTheDocument());
	});

	it("cancela a exclusão sem enviar nada", async () => {
		const { fetchMock } = openWellbeingPage({
			...categoriesList,
			...emptyModules,
		});
		const user = userEvent.setup();

		await user.click(
			await screen.findByRole("button", { name: "Excluir Sono" }),
		);
		const dialog = await screen.findByRole("alertdialog", {
			name: "Excluir categoria",
		});
		await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(
			requestsTo(fetchMock, deleteCategoryRoute(CATEGORY_SLEEP.id)),
		).toHaveLength(0);
	});
	it("mostra o status e só oferece desativar na categoria ativa", async () => {
		const inactive = { ...CATEGORY_BREATHING, is_active: false };
		openWellbeingPage({
			[CATEGORIES_ROUTE]: () =>
				jsonResponse(200, pageOf([CATEGORY_SLEEP, inactive])),
			...emptyModules,
		});

		const table = await categoriesTable();

		const [, sleepRow, breathingRow] = within(table).getAllByRole("row");
		expect(sleepRow).toHaveTextContent("Ativa");
		expect(breathingRow).toHaveTextContent("Inativa");
		expect(
			within(table).getByRole("button", { name: "Desativar Sono" }),
		).toBeInTheDocument();
		expect(
			within(table).queryByRole("button", { name: "Desativar Respiração" }),
		).not.toBeInTheDocument();
		expect(
			within(table).getByRole("button", { name: "Editar Respiração" }),
		).toBeInTheDocument();
	});

	it("desativa a categoria depois da confirmação", async () => {
		let deactivated = false;
		const { fetchMock } = openWellbeingPage({
			[CATEGORIES_ROUTE]: () =>
				jsonResponse(
					200,
					pageOf([
						{ ...CATEGORY_SLEEP, is_active: !deactivated },
						CATEGORY_BREATHING,
					]),
				),
			[updateCategoryRoute(CATEGORY_SLEEP.id)]: () => {
				deactivated = true;
				return jsonResponse(200, { ...CATEGORY_SLEEP, is_active: false });
			},
			...emptyModules,
		});
		const user = userEvent.setup();

		await user.click(
			await screen.findByRole("button", { name: "Desativar Sono" }),
		);
		const dialog = await screen.findByRole("alertdialog", {
			name: "Desativar categoria",
		});
		expect(dialog).toHaveAccessibleDescription(
			'A categoria "Sono" e os conteúdos dela deixarão de aparecer no app do professor. Nada é excluído, e a categoria pode ser reativada depois, pela edição.',
		);
		await user.click(within(dialog).getByRole("button", { name: "Desativar" }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(
			requestsTo(fetchMock, updateCategoryRoute(CATEGORY_SLEEP.id))[0].body,
		).toEqual({ is_active: false });
		expect(
			await screen.findByText("Categoria Sono desativada."),
		).toBeInTheDocument();
		await waitFor(async () =>
			expect(
				within(await categoriesTable()).queryByRole("button", {
					name: "Desativar Sono",
				}),
			).not.toBeInTheDocument(),
		);
	});

	it("mostra na confirmação o erro ao desativar", async () => {
		openWellbeingPage({
			...categoriesList,
			[updateCategoryRoute(CATEGORY_SLEEP.id)]: () =>
				errorResponse(500, "INTERNAL_ERROR", "Erro interno."),
			...emptyModules,
		});
		const user = userEvent.setup();

		await user.click(
			await screen.findByRole("button", { name: "Desativar Sono" }),
		);
		const dialog = await screen.findByRole("alertdialog", {
			name: "Desativar categoria",
		});
		await user.click(within(dialog).getByRole("button", { name: "Desativar" }));

		expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
		await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
		await waitFor(() => expect(dialog).not.toBeInTheDocument());
	});

	it("edita o nome e reativa pela edição", async () => {
		const inactive = { ...CATEGORY_SLEEP, is_active: false };
		const { fetchMock } = openWellbeingPage({
			[CATEGORIES_ROUTE]: () => jsonResponse(200, pageOf([inactive])),
			[updateCategoryRoute(CATEGORY_SLEEP.id)]: () =>
				jsonResponse(200, { ...CATEGORY_SLEEP, name: "Sono e descanso" }),
			...emptyModules,
		});
		const user = userEvent.setup();

		await user.click(
			await screen.findByRole("button", { name: "Editar Sono" }),
		);
		const dialog = await screen.findByRole("dialog", {
			name: "Editar categoria",
		});
		const name = within(dialog).getByLabelText("Nome da categoria");
		expect(name).toHaveValue("Sono");
		await user.clear(name);
		await user.type(name, "Sono e descanso");
		await user.click(within(dialog).getByRole("combobox", { name: "Status" }));
		await user.click(await screen.findByRole("option", { name: "Ativa" }));
		await user.click(
			within(dialog).getByRole("button", { name: "Salvar alterações" }),
		);

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(
			requestsTo(fetchMock, updateCategoryRoute(CATEGORY_SLEEP.id))[0].body,
		).toEqual({ name: "Sono e descanso", is_active: true });
		expect(
			await screen.findByText("Categoria Sono e descanso atualizada."),
		).toBeInTheDocument();
	});

	it("mostra no campo o nome repetido recusado na edição", async () => {
		openWellbeingPage({
			...categoriesList,
			[updateCategoryRoute(CATEGORY_SLEEP.id)]: () =>
				errorResponse(400, "VALIDATION", "Dados inválidos.", {
					name: ["Já existe uma categoria com este nome."],
				}),
			...emptyModules,
		});
		const user = userEvent.setup();

		await user.click(
			await screen.findByRole("button", { name: "Editar Sono" }),
		);
		const dialog = await screen.findByRole("dialog", {
			name: "Editar categoria",
		});
		const name = within(dialog).getByLabelText("Nome da categoria");
		await user.clear(name);
		await user.type(name, "respiração");
		await user.click(
			within(dialog).getByRole("button", { name: "Salvar alterações" }),
		);

		expect(
			await within(dialog).findByText("Já existe uma categoria com este nome."),
		).toBeInTheDocument();
	});

	it("fecha a edição com Esc, mas não durante o envio", async () => {
		const pendingUpdate = deferredResponse();
		openWellbeingPage({
			...categoriesList,
			[updateCategoryRoute(CATEGORY_SLEEP.id)]: () => pendingUpdate.promise,
			...emptyModules,
		});
		const user = userEvent.setup();
		const openDialog = async () => {
			await user.click(
				await screen.findByRole("button", { name: "Editar Sono" }),
			);
			return screen.findByRole("dialog", { name: "Editar categoria" });
		};

		const idleDialog = await openDialog();
		await user.keyboard("{Escape}");
		await waitFor(() => expect(idleDialog).not.toBeInTheDocument());

		const busyDialog = await openDialog();
		await user.click(
			within(busyDialog).getByRole("button", { name: "Salvar alterações" }),
		);
		await within(busyDialog).findByRole("button", { name: "Salvando…" });
		await user.keyboard("{Escape}");

		expect(busyDialog).toBeInTheDocument();
		pendingUpdate.resolve(jsonResponse(200, CATEGORY_SLEEP));
		await waitFor(() => expect(busyDialog).not.toBeInTheDocument());
	});
});
