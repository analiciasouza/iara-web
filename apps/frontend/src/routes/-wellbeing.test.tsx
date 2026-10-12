import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { WellbeingModule } from "#/api/wellbeing";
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
	CREATE_MODULE_ROUTE,
	categoriesList,
	DRAFT_MODULE,
	MODULES_ROUTE,
	moduleRoute,
	moduleRow,
	openWellbeingPage,
	PUBLISHED_MODULE,
} from "#/test/wellbeing-fixtures";

vi.mock("@tanstack/react-devtools", () => ({ TanStackDevtools: () => null }));

const TWO_MODULES = pageOf([PUBLISHED_MODULE, DRAFT_MODULE]);
const GET_PUBLISHED = moduleRoute("GET", PUBLISHED_MODULE.id);
const UPDATE_PUBLISHED = moduleRoute("PATCH", PUBLISHED_MODULE.id);
const DELETE_PUBLISHED = moduleRoute("DELETE", PUBLISHED_MODULE.id);
const DELETE_DRAFT = moduleRoute("DELETE", DRAFT_MODULE.id);

const NEW_MODULE: WellbeingModule = {
	id: "8a6e0f1c-0000-4000-8000-0000000000d9",
	category: CATEGORY_BREATHING.id,
	title: "Respiração guiada",
	summary: "Três minutos de pausa.",
	body: "Inspire e expire.",
	is_published: true,
	position: 2,
	media: [],
	created_at: "2026-10-11T12:00:00Z",
	updated_at: "2026-10-11T12:00:00Z",
};
const GET_NEW = moduleRoute("GET", NEW_MODULE.id);
const UPDATE_NEW = moduleRoute("PATCH", NEW_MODULE.id);

function listOf(page = TWO_MODULES) {
	return {
		...categoriesList,
		[MODULES_ROUTE]: () => jsonResponse(200, page),
	};
}

const publishedDetail = {
	[GET_PUBLISHED]: () => jsonResponse(200, PUBLISHED_MODULE),
};

describe("rota /wellbeing — lista", () => {
	it("mostra o cabeçalho e o cartão da lista com o botão de cadastro", async () => {
		openWellbeingPage(listOf());

		const main = await screen.findByRole("main");
		expect(
			within(main).getByRole("heading", { level: 1, name: "Bem-estar" }),
		).toBeInTheDocument();
		expect(
			within(main).getByText(
				"Cadastre e gerencie os módulos de bem-estar disponíveis para os professores.",
			),
		).toBeInTheDocument();
		const list = await within(main).findByRole("region", {
			name: "Lista de módulos",
		});
		expect(
			within(list).getByRole("heading", { level: 2, name: "Lista de módulos" }),
		).toBeInTheDocument();
		expect(
			within(list).getByRole("button", { name: "Cadastrar módulo" }),
		).toBeInTheDocument();
	});

	it("lista os módulos com a categoria pelo nome, a publicação em texto e as ações", async () => {
		const { fetchMock } = openWellbeingPage(listOf());

		const table = await screen.findByRole("table", {
			name: "Lista de módulos",
		});
		expect(
			within(table)
				.getAllByRole("columnheader")
				.map((header) => header.textContent),
		).toEqual(["Título", "Categoria", "Publicação", "Ações"]);

		const publishedRow = await moduleRow("Higiene do sono");
		expect(within(publishedRow).getByText("Sono")).toBeInTheDocument();
		expect(within(publishedRow).getByText("Publicado")).toBeInTheDocument();
		for (const name of ["Editar Higiene do sono", "Excluir Higiene do sono"]) {
			expect(within(publishedRow).getByRole("button", { name })).toBeEnabled();
		}

		const draftRow = await moduleRow("Pausa para respirar");
		expect(within(draftRow).getByText("Respiração")).toBeInTheDocument();
		expect(within(draftRow).getByText("Rascunho")).toBeInTheDocument();

		const [request] = requestsTo(fetchMock, MODULES_ROUTE);
		// Sem filtro, ordenação nem pesquisa: só o que o endpoint aceita.
		expect([...request.url.searchParams.keys()]).toEqual(["page", "page_size"]);
		expect(request.url.searchParams.get("page")).toBe("1");
		expect(request.url.searchParams.get("page_size")).toBe("20");
	});

	it("módulo de categoria que não veio na listagem mostra um traço", async () => {
		openWellbeingPage(
			listOf(pageOf([{ ...PUBLISHED_MODULE, category: "outra-categoria" }])),
		);

		const row = await moduleRow("Higiene do sono");
		expect(within(row).getByText("—")).toBeInTheDocument();
	});

	it("enquanto carrega, mostra o skeleton da tabela", async () => {
		const pendingList = deferredResponse();
		openWellbeingPage({
			...categoriesList,
			[MODULES_ROUTE]: () => pendingList.promise,
		});

		expect(await screen.findByText("Carregando módulos…")).toBeInTheDocument();
		const main = screen.getByRole("main");
		// Cinco linhas de quatro colunas.
		expect(main.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(20);
		expect(screen.getAllByRole("columnheader")).toHaveLength(4);

		pendingList.resolve(jsonResponse(200, TWO_MODULES));

		await moduleRow("Higiene do sono");
		expect(main.querySelector('[data-slot="skeleton"]')).toBeNull();
		expect(screen.queryByText("Carregando módulos…")).toBeNull();
	});

	it("segue no skeleton até as categorias chegarem, para não mostrar id no lugar do nome", async () => {
		const pendingCategories = deferredResponse();
		const { fetchMock } = openWellbeingPage({
			[CATEGORIES_ROUTE]: () => pendingCategories.promise,
			[MODULES_ROUTE]: () => jsonResponse(200, TWO_MODULES),
		});

		expect(await screen.findByText("Carregando módulos…")).toBeInTheDocument();
		await waitFor(() =>
			expect(requestsTo(fetchMock, MODULES_ROUTE)).toHaveLength(1),
		);
		expect(screen.queryByText("Higiene do sono")).not.toBeInTheDocument();

		pendingCategories.resolve(
			jsonResponse(200, pageOf([CATEGORY_SLEEP, CATEGORY_BREATHING])),
		);

		const row = await moduleRow("Higiene do sono");
		expect(within(row).getByText("Sono")).toBeInTheDocument();
	});

	it("sem módulos, diz o que não existe e como criar", async () => {
		openWellbeingPage(listOf(pageOf([])));

		expect(
			await screen.findByText(
				'Nenhum módulo cadastrado ainda. Use "Cadastrar módulo" para criar o primeiro.',
			),
		).toBeInTheDocument();
		expect(screen.queryByRole("navigation", { name: "Paginação" })).toBeNull();
	});

	it("em erro, mostra a mensagem do backend e busca de novo ao tentar novamente", async () => {
		let attempts = 0;
		const { fetchMock } = openWellbeingPage({
			...categoriesList,
			[MODULES_ROUTE]: () => {
				attempts += 1;
				return attempts === 1
					? errorResponse(403, "FORBIDDEN", "Você não tem permissão.")
					: jsonResponse(200, TWO_MODULES);
			},
		});
		const user = userEvent.setup();

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Você não tem permissão.",
		);
		expect(
			screen.getByRole("heading", { name: "Lista de módulos" }),
		).toBeInTheDocument();
		expect(screen.queryByRole("table")).not.toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Tentar novamente" }));

		await moduleRow("Higiene do sono");
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		expect(requestsTo(fetchMock, MODULES_ROUTE)).toHaveLength(2);
	});

	it("erro ao buscar as categorias também vira erro da lista, com nova tentativa", async () => {
		let attempts = 0;
		const { fetchMock } = openWellbeingPage({
			[MODULES_ROUTE]: () => jsonResponse(200, TWO_MODULES),
			[CATEGORIES_ROUTE]: () => {
				attempts += 1;
				return attempts === 1
					? errorResponse(403, "FORBIDDEN", "Você não tem permissão.")
					: jsonResponse(200, pageOf([CATEGORY_SLEEP, CATEGORY_BREATHING]));
			},
		});
		const user = userEvent.setup();

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Você não tem permissão.",
		);

		await user.click(screen.getByRole("button", { name: "Tentar novamente" }));

		const row = await moduleRow("Higiene do sono");
		expect(within(row).getByText("Sono")).toBeInTheDocument();
		expect(requestsTo(fetchMock, CATEGORIES_ROUTE)).toHaveLength(2);
		// Só a busca que falhou é repetida.
		expect(requestsTo(fetchMock, MODULES_ROUTE)).toHaveLength(1);
	});
});

describe("rota /wellbeing — paginação no servidor", () => {
	it("pede a próxima página ao backend e mantém a anterior visível enquanto carrega", async () => {
		const pendingSecondPage = deferredResponse();
		const { fetchMock, router } = openWellbeingPage({
			...categoriesList,
			[MODULES_ROUTE]: ({ url }) =>
				url.searchParams.get("page") === "1"
					? jsonResponse(200, pageOf([PUBLISHED_MODULE], 45))
					: pendingSecondPage.promise,
		});
		const user = userEvent.setup();

		await moduleRow("Higiene do sono");
		const pagination = screen.getByRole("navigation", { name: "Paginação" });
		expect(within(pagination).getByText("Página 1 de 3")).toBeInTheDocument();
		expect(
			within(pagination).getByRole("button", { name: "Anterior" }),
		).toBeDisabled();

		await user.click(
			within(pagination).getByRole("button", { name: "Próxima" }),
		);

		expect(await screen.findByText("Atualizando a lista…")).toBeInTheDocument();
		// A página anterior continua na tela: a tabela não some nem pula.
		expect(await moduleRow("Higiene do sono")).toBeInTheDocument();
		expect(router.state.location.search).toEqual({ page: 2 });

		pendingSecondPage.resolve(jsonResponse(200, pageOf([DRAFT_MODULE], 45)));

		await moduleRow("Pausa para respirar");
		expect(screen.queryByText("Higiene do sono")).not.toBeInTheDocument();
		expect(screen.getByText("Página 2 de 3")).toBeInTheDocument();
		const requests = requestsTo(fetchMock, MODULES_ROUTE);
		expect(requests.map(({ url }) => url.searchParams.get("page"))).toEqual([
			"1",
			"2",
		]);
	});

	it("abre direto na página da URL e volta à primeira sem deixar page na URL", async () => {
		const { fetchMock, router } = openWellbeingPage(
			listOf(pageOf([PUBLISHED_MODULE], 45)),
			"/wellbeing?page=2",
		);
		const user = userEvent.setup();

		expect(await screen.findByText("Página 2 de 3")).toBeInTheDocument();
		expect(
			requestsTo(fetchMock, MODULES_ROUTE)[0].url.searchParams.get("page"),
		).toBe("2");

		await user.click(screen.getByRole("button", { name: "Anterior" }));

		expect(await screen.findByText("Página 1 de 3")).toBeInTheDocument();
		expect(router.state.location.search).toEqual({});
	});

	it("page inválida na URL cai na primeira página", async () => {
		const { fetchMock } = openWellbeingPage(listOf(), "/wellbeing?page=abc");

		await moduleRow("Higiene do sono");
		expect(
			requestsTo(fetchMock, MODULES_ROUTE)[0].url.searchParams.get("page"),
		).toBe("1");
	});
});

type User = ReturnType<typeof userEvent.setup>;

async function openCreateDialog() {
	const user = userEvent.setup();
	await user.click(
		await screen.findByRole("button", { name: "Cadastrar módulo" }),
	);
	const dialog = await screen.findByRole("dialog", {
		name: "Cadastrar módulo",
	});
	return { user, dialog };
}

async function chooseOption(
	user: User,
	dialog: HTMLElement,
	label: string,
	option: string,
) {
	await user.click(within(dialog).getByRole("combobox", { name: label }));
	await user.click(await screen.findByRole("option", { name: option }));
}

function saveButton(dialog: HTMLElement) {
	return within(dialog).getByRole("button", { name: "Salvar" });
}

async function fillRequiredFields(user: User, dialog: HTMLElement) {
	await user.type(
		await within(dialog).findByLabelText("Título"),
		"Respiração guiada",
	);
	await chooseOption(user, dialog, "Categoria", "Respiração");
}

describe("rota /wellbeing — cadastrar", () => {
	it("abre com os padrões do backend e sem a área de anexos", async () => {
		openWellbeingPage(listOf());
		const { dialog } = await openCreateDialog();

		expect(dialog).toHaveAccessibleDescription(
			"Informe os dados do módulo. Os anexos são enviados depois de salvar.",
		);
		expect(await within(dialog).findByLabelText("Título")).toHaveValue("");
		expect(within(dialog).getByLabelText("Resumo")).toHaveValue("");
		expect(within(dialog).getByLabelText("Conteúdo (Markdown)")).toHaveValue(
			"",
		);
		expect(
			within(dialog).getByRole("combobox", { name: "Categoria" }),
		).toHaveTextContent("Selecione uma categoria");
		expect(
			within(dialog).getByRole("combobox", { name: "Publicação" }),
		).toHaveTextContent("Rascunho");
		expect(within(dialog).getByLabelText("Posição")).toHaveValue(0);
		// O upload exige o módulo já criado.
		expect(
			within(dialog).queryByRole("heading", { name: "Anexos" }),
		).not.toBeInTheDocument();
		expect(
			within(dialog).queryByLabelText("Adicionar anexo"),
		).not.toBeInTheDocument();
	});

	it("valida o óbvio no cliente sem chamar o backend", async () => {
		const { fetchMock } = openWellbeingPage(listOf());
		const { user, dialog } = await openCreateDialog();
		const titleInput = await within(dialog).findByLabelText("Título");

		await user.click(saveButton(dialog));

		const titleMessage = await within(dialog).findByText("Informe o título.");
		expect(titleInput).toHaveAttribute("aria-invalid", "true");
		expect(titleInput).toHaveAttribute("aria-describedby", titleMessage.id);
		const categoryMessage = within(dialog).getByText(
			"Selecione uma categoria.",
		);
		expect(
			within(dialog).getByRole("combobox", { name: "Categoria" }),
		).toHaveAttribute("aria-describedby", categoryMessage.id);
		expect(requestsTo(fetchMock, CREATE_MODULE_ROUTE)).toHaveLength(0);
	});

	it("espelha os limites do backend: tamanho do título e do resumo, posição inteira e não negativa", async () => {
		const { fetchMock } = openWellbeingPage(listOf());
		const { user, dialog } = await openCreateDialog();
		const positionInput = await within(dialog).findByLabelText("Posição");

		await user.click(within(dialog).getByLabelText("Título"));
		await user.paste("a".repeat(201));
		await user.click(within(dialog).getByLabelText("Resumo"));
		await user.paste("b".repeat(501));
		await user.clear(positionInput);
		await user.click(saveButton(dialog));

		expect(
			await within(dialog).findByText(
				"O título deve ter no máximo 200 caracteres.",
			),
		).toBeVisible();
		expect(
			within(dialog).getByText("O resumo deve ter no máximo 500 caracteres."),
		).toBeVisible();
		expect(
			within(dialog).getByText("Informe um número inteiro."),
		).toBeVisible();
		expect(positionInput).toHaveValue(null);

		await user.type(positionInput, "-1");
		expect(
			await within(dialog).findByText("A posição não pode ser negativa."),
		).toBeVisible();

		await user.clear(positionInput);
		await user.type(positionInput, "1.5");
		expect(
			await within(dialog).findByText("Informe um número inteiro."),
		).toBeVisible();
		expect(requestsTo(fetchMock, CREATE_MODULE_ROUTE)).toHaveLength(0);
	});

	it("trava o envio enquanto salva e, depois de criado, segue aberto como edição com a área de anexos", async () => {
		const pendingCreate = deferredResponse();
		let created = false;
		const { fetchMock } = openWellbeingPage({
			...categoriesList,
			[MODULES_ROUTE]: () =>
				jsonResponse(
					200,
					pageOf(created ? [NEW_MODULE, PUBLISHED_MODULE] : [PUBLISHED_MODULE]),
				),
			[CREATE_MODULE_ROUTE]: () => pendingCreate.promise,
			[GET_NEW]: () => jsonResponse(200, NEW_MODULE),
			[UPDATE_NEW]: () => jsonResponse(200, NEW_MODULE),
		});
		const { user, dialog } = await openCreateDialog();

		await fillRequiredFields(user, dialog);
		await user.type(
			within(dialog).getByLabelText("Resumo"),
			"Três minutos de pausa.",
		);
		await user.type(
			within(dialog).getByLabelText("Conteúdo (Markdown)"),
			"Inspire e expire.",
		);
		await chooseOption(user, dialog, "Publicação", "Publicado");
		const positionInput = within(dialog).getByLabelText("Posição");
		await user.clear(positionInput);
		await user.type(positionInput, "2");
		await user.click(saveButton(dialog));

		expect(
			await within(dialog).findByRole("button", { name: "Salvando…" }),
		).toBeDisabled();
		expect(
			within(dialog).getByRole("button", { name: "Cancelar" }),
		).toBeDisabled();
		// Esc não fecha no meio do envio: o resultado ficaria sem ser visto.
		await user.keyboard("{Escape}");
		expect(dialog).toBeInTheDocument();

		created = true;
		pendingCreate.resolve(jsonResponse(201, NEW_MODULE));

		expect(
			await within(dialog).findByText(
				"Módulo Respiração guiada cadastrado. Agora você pode adicionar anexos.",
			),
		).toBeInTheDocument();
		expect(dialog).toHaveAccessibleName("Editar módulo");
		expect(requestsTo(fetchMock, CREATE_MODULE_ROUTE)[0].body).toEqual({
			title: "Respiração guiada",
			summary: "Três minutos de pausa.",
			body: "Inspire e expire.",
			category: CATEGORY_BREATHING.id,
			is_published: true,
			position: 2,
		});
		expect(requestsTo(fetchMock, MODULES_ROUTE)).toHaveLength(2);
		expect(
			within(dialog).getByRole("heading", { level: 3, name: "Anexos" }),
		).toBeInTheDocument();
		expect(within(dialog).getByLabelText("Adicionar anexo")).toBeEnabled();
		expect(
			await within(dialog).findByText(
				"Nenhum anexo enviado ainda. Use a área acima para enviar o primeiro.",
			),
		).toBeInTheDocument();

		// Salvar de novo edita o módulo recém-criado em vez de criar outro.
		await user.click(saveButton(dialog));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, CREATE_MODULE_ROUTE)).toHaveLength(1);
		expect(requestsTo(fetchMock, UPDATE_NEW)).toHaveLength(1);
		expect(await moduleRow("Respiração guiada")).toBeInTheDocument();
		expect(
			screen.getByText("Módulo Respiração guiada atualizado."),
		).toBeInTheDocument();
	});

	it("leva o erro de details do backend para o campo certo", async () => {
		openWellbeingPage({
			...listOf(),
			[CREATE_MODULE_ROUTE]: () =>
				errorResponse(400, "VALIDATION", "Dados inválidos.", {
					title: [
						"Certifique-se de que este campo não tenha mais de 200 caracteres.",
					],
				}),
		});
		const { user, dialog } = await openCreateDialog();

		await fillRequiredFields(user, dialog);
		await user.click(saveButton(dialog));

		const message = await within(dialog).findByText(
			"Certifique-se de que este campo não tenha mais de 200 caracteres.",
		);
		const titleInput = within(dialog).getByLabelText("Título");
		expect(titleInput).toHaveAttribute("aria-invalid", "true");
		expect(titleInput).toHaveAttribute("aria-describedby", message.id);
		expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
		expect(saveButton(dialog)).toBeEnabled();
		// Sem módulo salvo, a área de anexos continua fora.
		expect(dialog).toHaveAccessibleName("Cadastrar módulo");
	});

	it("mostra erro sem details como alerta acima do formulário", async () => {
		openWellbeingPage({
			...listOf(),
			[CREATE_MODULE_ROUTE]: () =>
				errorResponse(
					429,
					"RATE_LIMITED",
					"Muitas requisições. Tente novamente mais tarde.",
				),
		});
		const { user, dialog } = await openCreateDialog();

		await fillRequiredFields(user, dialog);
		await user.click(saveButton(dialog));

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(
			"Muitas requisições. Tente novamente mais tarde.",
		);
		expect(within(dialog).getByLabelText("Título")).toHaveAttribute(
			"aria-invalid",
			"false",
		);
	});

	it("enquanto as categorias carregam, mostra skeleton no lugar do formulário", async () => {
		const pendingCategories = deferredResponse();
		openWellbeingPage({
			[MODULES_ROUTE]: () => jsonResponse(200, TWO_MODULES),
			[CATEGORIES_ROUTE]: () => pendingCategories.promise,
		});
		const { dialog } = await openCreateDialog();

		expect(
			within(dialog).getByText("Carregando categorias…"),
		).toBeInTheDocument();
		expect(dialog.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(2);
		expect(within(dialog).queryByLabelText("Título")).not.toBeInTheDocument();

		pendingCategories.resolve(jsonResponse(200, pageOf([CATEGORY_SLEEP])));

		expect(await within(dialog).findByLabelText("Título")).toBeInTheDocument();
		expect(dialog.querySelector('[data-slot="skeleton"]')).toBeNull();
	});

	it("em erro ao carregar as categorias, permite tentar novamente", async () => {
		let attempts = 0;
		openWellbeingPage({
			[MODULES_ROUTE]: () => jsonResponse(200, TWO_MODULES),
			[CATEGORIES_ROUTE]: () => {
				attempts += 1;
				// Falham a busca da tela e a que o diálogo refaz ao abrir.
				return attempts <= 2
					? errorResponse(403, "FORBIDDEN", "Você não tem permissão.")
					: jsonResponse(200, pageOf([CATEGORY_SLEEP]));
			},
		});
		await screen.findByRole("alert");
		const { user, dialog } = await openCreateDialog();

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(
			"Você não tem permissão.",
		);
		expect(within(dialog).queryByLabelText("Título")).not.toBeInTheDocument();

		await user.click(
			within(dialog).getByRole("button", { name: "Tentar novamente" }),
		);

		expect(await within(dialog).findByLabelText("Título")).toBeInTheDocument();
		expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
	});

	it("sem nenhuma categoria, explica por que não dá para cadastrar", async () => {
		openWellbeingPage({
			[MODULES_ROUTE]: () => jsonResponse(200, pageOf([])),
			[CATEGORIES_ROUTE]: () => jsonResponse(200, pageOf([])),
		});
		const { dialog } = await openCreateDialog();

		expect(
			await within(dialog).findByText(
				"Nenhuma categoria de bem-estar cadastrada. O módulo precisa de uma categoria para ser salvo.",
			),
		).toBeInTheDocument();
		expect(within(dialog).queryByLabelText("Título")).not.toBeInTheDocument();
		expect(
			within(dialog).queryByRole("button", { name: "Salvar" }),
		).not.toBeInTheDocument();
	});

	it("cancelar fecha sem salvar e devolve o foco a quem abriu", async () => {
		const { fetchMock } = openWellbeingPage(listOf());
		const { user, dialog } = await openCreateDialog();

		await user.type(await within(dialog).findByLabelText("Título"), "Teste");
		await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, CREATE_MODULE_ROUTE)).toHaveLength(0);
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: "Cadastrar módulo" }),
			).toHaveFocus(),
		);

		await user.click(screen.getByRole("button", { name: "Cadastrar módulo" }));
		expect(await screen.findByLabelText("Título")).toHaveValue("");
	});
});

async function openRowDialog(buttonName: string, dialogName: string) {
	const user = userEvent.setup();
	await user.click(await screen.findByRole("button", { name: buttonName }));
	const dialog = await screen.findByRole(
		dialogName === "Excluir módulo" ? "alertdialog" : "dialog",
		{ name: dialogName },
	);
	return { user, dialog };
}

function openEditDialog() {
	return openRowDialog("Editar Higiene do sono", "Editar módulo");
}

function openDeleteDialog(title = "Higiene do sono") {
	return openRowDialog(`Excluir ${title}`, "Excluir módulo");
}

describe("rota /wellbeing — editar", () => {
	it("abre com os dados atuais do módulo e a área de anexos", async () => {
		openWellbeingPage({ ...listOf(), ...publishedDetail });

		const { dialog } = await openEditDialog();

		expect(dialog).toHaveAccessibleDescription(
			"Altere os dados do módulo e gerencie os anexos.",
		);
		expect(within(dialog).getByLabelText("Título")).toHaveValue(
			"Higiene do sono",
		);
		expect(within(dialog).getByLabelText("Resumo")).toHaveValue(
			"Hábitos para dormir melhor.",
		);
		expect(within(dialog).getByLabelText("Conteúdo (Markdown)")).toHaveValue(
			"# Higiene do sono\n\nDurma bem.",
		);
		expect(
			within(dialog).getByRole("combobox", { name: "Categoria" }),
		).toHaveTextContent("Sono");
		expect(
			within(dialog).getByRole("combobox", { name: "Publicação" }),
		).toHaveTextContent("Publicado");
		expect(within(dialog).getByLabelText("Posição")).toHaveValue(0);
		expect(
			within(dialog).getByRole("heading", { level: 3, name: "Anexos" }),
		).toBeInTheDocument();
	});

	it("salva as alterações, fecha o diálogo e mostra a lista atualizada", async () => {
		let saved = false;
		const updated = {
			...PUBLISHED_MODULE,
			title: "Sono reparador",
			category: CATEGORY_BREATHING.id,
			is_published: false,
		};
		const { fetchMock } = openWellbeingPage({
			...categoriesList,
			...publishedDetail,
			[MODULES_ROUTE]: () =>
				jsonResponse(200, pageOf([saved ? updated : PUBLISHED_MODULE])),
			[UPDATE_PUBLISHED]: () => {
				saved = true;
				return jsonResponse(200, updated);
			},
		});
		const { user, dialog } = await openEditDialog();

		const titleInput = within(dialog).getByLabelText("Título");
		await user.clear(titleInput);
		await user.type(titleInput, "Sono reparador");
		await chooseOption(user, dialog, "Categoria", "Respiração");
		await chooseOption(user, dialog, "Publicação", "Rascunho");
		await user.click(saveButton(dialog));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, UPDATE_PUBLISHED)[0].body).toEqual({
			title: "Sono reparador",
			summary: "Hábitos para dormir melhor.",
			body: "# Higiene do sono\n\nDurma bem.",
			category: CATEGORY_BREATHING.id,
			is_published: false,
			position: 0,
		});
		const row = await moduleRow("Sono reparador");
		expect(within(row).getByText("Respiração")).toBeInTheDocument();
		expect(within(row).getByText("Rascunho")).toBeInTheDocument();
		expect(
			screen.getByText("Módulo Sono reparador atualizado."),
		).toBeInTheDocument();
	});

	it("leva o erro de details para o campo e não fecha", async () => {
		openWellbeingPage({
			...listOf(),
			...publishedDetail,
			[UPDATE_PUBLISHED]: () =>
				errorResponse(400, "VALIDATION", "Dados inválidos.", {
					position: [
						"Certifique-se de que este valor seja maior ou igual a 0.",
					],
				}),
		});
		const { user, dialog } = await openEditDialog();

		await user.click(saveButton(dialog));

		const message = await within(dialog).findByText(
			"Certifique-se de que este valor seja maior ou igual a 0.",
		);
		const positionInput = within(dialog).getByLabelText("Posição");
		expect(positionInput).toHaveAttribute("aria-invalid", "true");
		expect(positionInput).toHaveAttribute("aria-describedby", message.id);
	});

	it("erro do backend em chave que não é campo do formulário vira alerta", async () => {
		openWellbeingPage({
			...listOf(),
			...publishedDetail,
			[UPDATE_PUBLISHED]: () =>
				errorResponse(400, "VALIDATION", "Dados inválidos.", {
					non_field_errors: ["Não foi possível salvar o módulo."],
				}),
		});
		const { user, dialog } = await openEditDialog();

		await user.click(saveButton(dialog));

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(
			"Não foi possível salvar o módulo.",
		);
	});

	it("módulo que deixou de existir vira alerta de não encontrado", async () => {
		openWellbeingPage({
			...listOf(),
			...publishedDetail,
			[UPDATE_PUBLISHED]: () =>
				errorResponse(404, "NOT_FOUND", "Recurso não encontrado."),
		});
		const { user, dialog } = await openEditDialog();

		await user.click(saveButton(dialog));

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(
			"Recurso não encontrado.",
		);
	});

	it("Esc fecha sem salvar e devolve o foco à ação da linha", async () => {
		const { fetchMock } = openWellbeingPage({
			...listOf(),
			...publishedDetail,
		});
		const { user, dialog } = await openEditDialog();

		await user.keyboard("{Escape}");

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: "Editar Higiene do sono" }),
			).toHaveFocus(),
		);
		expect(requestsTo(fetchMock, UPDATE_PUBLISHED)).toHaveLength(0);
	});
});

describe("rota /wellbeing — excluir", () => {
	it("pede confirmação com o título do módulo antes de excluir", async () => {
		const { fetchMock } = openWellbeingPage(listOf());

		const { user, dialog } = await openDeleteDialog();

		expect(dialog).toHaveAccessibleDescription(
			'O módulo "Higiene do sono" e os anexos dele serão excluídos. Esta ação não pode ser desfeita.',
		);
		expect(requestsTo(fetchMock, DELETE_PUBLISHED)).toHaveLength(0);

		await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, DELETE_PUBLISHED)).toHaveLength(0);
	});

	it("exclui, trava o botão durante o envio e atualiza a lista", async () => {
		const pendingDelete = deferredResponse();
		let deleted = false;
		const { fetchMock } = openWellbeingPage({
			...categoriesList,
			[MODULES_ROUTE]: () =>
				jsonResponse(
					200,
					pageOf(deleted ? [DRAFT_MODULE] : [PUBLISHED_MODULE, DRAFT_MODULE]),
				),
			[DELETE_PUBLISHED]: () => pendingDelete.promise,
		});
		const { user, dialog } = await openDeleteDialog();

		await user.click(within(dialog).getByRole("button", { name: "Excluir" }));

		expect(
			await within(dialog).findByRole("button", { name: "Excluindo…" }),
		).toBeDisabled();
		expect(
			within(dialog).getByRole("button", { name: "Cancelar" }),
		).toBeDisabled();

		deleted = true;
		pendingDelete.resolve(new Response(null, { status: 204 }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, DELETE_PUBLISHED)).toHaveLength(1);
		await waitFor(() =>
			expect(screen.queryByText("Higiene do sono")).not.toBeInTheDocument(),
		);
		expect(await moduleRow("Pausa para respirar")).toBeInTheDocument();
		expect(
			screen.getByText("Módulo Higiene do sono excluído."),
		).toBeInTheDocument();
	});

	it("em erro, mantém a confirmação aberta com a mensagem do backend", async () => {
		openWellbeingPage({
			...listOf(),
			[DELETE_PUBLISHED]: () =>
				errorResponse(500, "INTERNAL_ERROR", "Erro interno do servidor."),
		});
		const { user, dialog } = await openDeleteDialog();

		await user.click(within(dialog).getByRole("button", { name: "Excluir" }));

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(
			"Erro interno do servidor.",
		);
		expect(
			within(dialog).getByRole("button", { name: "Excluir" }),
		).toBeEnabled();
	});

	it("ao excluir a única linha de uma página, volta para a página anterior", async () => {
		let deleted = false;
		const { router } = openWellbeingPage(
			{
				...categoriesList,
				[MODULES_ROUTE]: ({ url }) => {
					if (url.searchParams.get("page") === "1") {
						return jsonResponse(200, pageOf([PUBLISHED_MODULE], 20));
					}
					// A página 2 deixa de existir quando perde a única linha.
					return deleted
						? errorResponse(404, "NOT_FOUND", "Página inválida.")
						: jsonResponse(200, pageOf([DRAFT_MODULE], 21));
				},
				[DELETE_DRAFT]: () => {
					deleted = true;
					return new Response(null, { status: 204 });
				},
			},
			"/wellbeing?page=2",
		);
		const { user, dialog } = await openDeleteDialog("Pausa para respirar");

		await user.click(within(dialog).getByRole("button", { name: "Excluir" }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(await moduleRow("Higiene do sono")).toBeInTheDocument();
		expect(router.state.location.search).toEqual({});
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		expect(
			screen.getByText("Módulo Pausa para respirar excluído."),
		).toBeInTheDocument();
	});

	it("a confirmação de uma ação some ao abrir o próximo diálogo", async () => {
		openWellbeingPage({
			...listOf(),
			[DELETE_PUBLISHED]: () => new Response(null, { status: 204 }),
		});
		const { user, dialog } = await openDeleteDialog();
		await user.click(within(dialog).getByRole("button", { name: "Excluir" }));
		await screen.findByText("Módulo Higiene do sono excluído.");

		await user.click(screen.getByRole("button", { name: "Cadastrar módulo" }));
		await screen.findByRole("dialog", { name: "Cadastrar módulo" });

		expect(
			screen.queryByText("Módulo Higiene do sono excluído."),
		).not.toBeInTheDocument();
	});
});
