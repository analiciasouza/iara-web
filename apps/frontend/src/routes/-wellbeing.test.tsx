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
	link_url: "",
	link_title: "",
	cover: null,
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

function listRegion() {
	return screen.findByRole("region", { name: "Lista de conteúdo" });
}

describe("rota /wellbeing — lista", () => {
	it("mostra o cabeçalho e o cartão da lista com o botão de cadastro", async () => {
		openWellbeingPage(listOf());

		const main = await screen.findByRole("main");
		expect(
			within(main).getByRole("heading", { level: 1, name: "Bem-estar" }),
		).toBeInTheDocument();
		expect(
			within(main).getByText(
				"Cadastre e gerencie os conteúdos de bem-estar disponíveis para os professores.",
			),
		).toBeInTheDocument();
		const list = await listRegion();
		expect(
			within(list).getByRole("heading", {
				level: 2,
				name: "Lista de conteúdo",
			}),
		).toBeInTheDocument();
		expect(
			within(list).getByRole("button", { name: "Cadastrar conteúdo" }),
		).toBeInTheDocument();
	});

	it("lista os conteúdos com o rótulo antes da categoria e da visibilidade, e as ações", async () => {
		const { fetchMock } = openWellbeingPage(listOf());

		const table = await screen.findByRole("table", {
			name: "Lista de conteúdo",
		});
		expect(
			within(table)
				.getAllByRole("columnheader")
				.map((header) => header.textContent),
		).toEqual(["Capa", "Título", "Categoria", "Visibilidade", "Ações"]);

		const publishedRow = await moduleRow("Higiene do sono");
		expect(
			within(publishedRow)
				.getAllByRole("cell")
				.slice(0, 4)
				.map((cell) => cell.textContent),
		).toEqual([
			// A capa é só a miniatura, sem texto.
			"",
			"Higiene do sono",
			"Categoria: Sono",
			"Visibilidade: Publicado",
		]);
		for (const name of ["Editar Higiene do sono", "Excluir Higiene do sono"]) {
			expect(within(publishedRow).getByRole("button", { name })).toBeEnabled();
		}

		// Decorativa: o título, na mesma linha, já identifica o conteúdo.
		const coverThumbnail = publishedRow.querySelector("img");
		expect(coverThumbnail).toHaveAttribute("src", PUBLISHED_MODULE.cover);
		expect(coverThumbnail).toHaveAttribute("alt", "");

		const draftRow = await moduleRow("Pausa para respirar");
		expect(within(draftRow).getByText("Sem capa")).toBeInTheDocument();
		expect(draftRow.querySelector("img")).toBeNull();
		expect(within(draftRow).getByText("Respiração")).toBeInTheDocument();
		expect(within(draftRow).getByText("Rascunho")).toBeInTheDocument();

		const [request] = requestsTo(fetchMock, MODULES_ROUTE);
		// Sem filtro, ordenação nem pesquisa: só o que o endpoint aceita.
		expect([...request.url.searchParams.keys()]).toEqual(["page", "page_size"]);
		expect(request.url.searchParams.get("page")).toBe("1");
		expect(request.url.searchParams.get("page_size")).toBe("20");
	});

	it("conteúdo de categoria que não veio na listagem mostra um traço", async () => {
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

		expect(
			await screen.findByText("Carregando conteúdos…"),
		).toBeInTheDocument();
		const main = screen.getByRole("main");
		// Cinco linhas de cinco colunas.
		expect(main.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(25);
		expect(screen.getAllByRole("columnheader")).toHaveLength(5);

		pendingList.resolve(jsonResponse(200, TWO_MODULES));

		await moduleRow("Higiene do sono");
		expect(main.querySelector('[data-slot="skeleton"]')).toBeNull();
		expect(screen.queryByText("Carregando conteúdos…")).toBeNull();
	});

	it("segue no skeleton até as categorias chegarem, para não mostrar id no lugar do nome", async () => {
		const pendingCategories = deferredResponse();
		const { fetchMock } = openWellbeingPage({
			[CATEGORIES_ROUTE]: () => pendingCategories.promise,
			[MODULES_ROUTE]: () => jsonResponse(200, TWO_MODULES),
		});

		expect(
			await screen.findByText("Carregando conteúdos…"),
		).toBeInTheDocument();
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

	it("sem conteúdos, diz o que não existe e como criar", async () => {
		openWellbeingPage(listOf(pageOf([])));

		expect(
			await screen.findByText(
				'Nenhum conteúdo cadastrado ainda. Use "Cadastrar conteúdo" para criar o primeiro.',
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
			screen.getByRole("heading", { name: "Lista de conteúdo" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("table", { name: "Lista de conteúdo" }),
		).not.toBeInTheDocument();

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

	it("editar a partir de outra página volta para a mesma página da lista", async () => {
		const { router } = openWellbeingPage(
			{ ...listOf(pageOf([PUBLISHED_MODULE], 45)), ...publishedDetail },
			"/wellbeing?page=2",
		);
		const { user, form } = await openEditForm();

		await user.click(within(form).getByRole("button", { name: "Cancelar" }));

		expect(await screen.findByText("Página 2 de 3")).toBeInTheDocument();
		expect(router.state.location.search).toEqual({ page: 2 });
	});
});

type User = ReturnType<typeof userEvent.setup>;

async function openCreateForm() {
	const user = userEvent.setup();
	await user.click(
		await screen.findByRole("button", { name: "Cadastrar conteúdo" }),
	);
	const form = await screen.findByRole("region", {
		name: "Cadastro de conteúdo",
	});
	return { user, form };
}

async function openEditForm() {
	const user = userEvent.setup();
	await user.click(
		await screen.findByRole("button", { name: "Editar Higiene do sono" }),
	);
	const form = await screen.findByRole("region", { name: "Editar conteúdo" });
	return { user, form };
}

function visibilitySelect(form: HTMLElement) {
	return within(form).getByRole("combobox", { name: "Visibilidade" });
}

async function chooseVisibility(user: User, form: HTMLElement, option: string) {
	await user.click(visibilitySelect(form));
	await user.click(await screen.findByRole("option", { name: option }));
}

function categoryOption(form: HTMLElement, name: string) {
	return within(form).getByRole("radio", { name });
}

/** "Posição" fica na seção recolhível "Avançado", fechada por padrão. */
async function openAdvanced(user: User, form: HTMLElement) {
	const toggle = within(form).getByRole("button", { name: "Avançado" });
	expect(toggle).toHaveAttribute("aria-expanded", "false");
	await user.click(toggle);
}

function saveButton(form: HTMLElement) {
	return within(form).getByRole("button", { name: "Salvar" });
}

async function fillRequiredFields(user: User, form: HTMLElement) {
	await user.type(
		await within(form).findByLabelText("Título"),
		"Respiração guiada",
	);
	await user.click(categoryOption(form, "Respiração"));
}

describe("rota /wellbeing — cadastrar", () => {
	it("abre o formulário no cartão, no lugar da lista, com os padrões do backend e sem anexos", async () => {
		openWellbeingPage(listOf());
		const { user, form } = await openCreateForm();

		expect(
			within(form).getByRole("heading", {
				level: 2,
				name: "Cadastro de conteúdo",
			}),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("region", { name: "Lista de conteúdo" }),
		).not.toBeInTheDocument();
		// O botão que abriu saiu da tela: o foco vai para o conteúdo novo do cartão.
		expect(form.parentElement).toHaveFocus();

		expect(await within(form).findByLabelText("Título")).toHaveValue("");
		expect(within(form).getByLabelText("Resumo")).toHaveValue("");
		expect(within(form).getByLabelText("Conteúdo (Markdown)")).toHaveValue("");
		const categoryGroup = within(form).getByRole("radiogroup", {
			name: "Categoria",
		});
		expect(
			within(categoryGroup)
				.getAllByRole("radio")
				.map((radio) => radio.getAttribute("aria-checked")),
		).toEqual(["false", "false"]);
		expect(categoryOption(form, "Sono")).toBeInTheDocument();
		expect(categoryOption(form, "Respiração")).toBeInTheDocument();
		expect(visibilitySelect(form)).toHaveTextContent("Rascunho");
		// Cinza no cadastro, como no frame.
		expect(visibilitySelect(form)).toHaveClass("bg-secondary");
		// Link e "Avançado" começam recolhidos no cadastro.
		expect(
			within(form).getByRole("button", { name: "Link externo (opcional)" }),
		).toHaveAttribute("aria-expanded", "false");
		await openAdvanced(user, form);
		expect(within(form).getByLabelText("Posição")).toHaveValue(0);
		// O upload exige o conteúdo já criado.
		expect(
			within(form).queryByLabelText("Adicionar anexo/imagem"),
		).not.toBeInTheDocument();
	});

	it("valida o óbvio no cliente sem chamar o backend", async () => {
		const { fetchMock } = openWellbeingPage(listOf());
		const { user, form } = await openCreateForm();
		const titleInput = await within(form).findByLabelText("Título");

		await user.click(saveButton(form));

		const titleMessage = await within(form).findByText("Informe o título.");
		expect(titleInput).toHaveAttribute("aria-invalid", "true");
		expect(titleInput).toHaveAttribute("aria-describedby", titleMessage.id);
		const categoryMessage = within(form).getByText("Selecione uma categoria.");
		const categoryGroup = within(form).getByRole("radiogroup", {
			name: "Categoria",
		});
		expect(categoryGroup).toHaveAttribute("aria-invalid", "true");
		expect(categoryGroup).toHaveAttribute(
			"aria-describedby",
			categoryMessage.id,
		);
		expect(requestsTo(fetchMock, CREATE_MODULE_ROUTE)).toHaveLength(0);
	});

	it("espelha os limites do backend: tamanho do título e do resumo, posição inteira e não negativa", async () => {
		const { fetchMock } = openWellbeingPage(listOf());
		const { user, form } = await openCreateForm();
		await openAdvanced(user, form);
		const positionInput = await within(form).findByLabelText("Posição");

		await user.click(within(form).getByLabelText("Título"));
		await user.paste("a".repeat(201));
		await user.click(within(form).getByLabelText("Resumo"));
		await user.paste("b".repeat(501));
		await user.clear(positionInput);
		await user.click(saveButton(form));

		expect(
			await within(form).findByText(
				"O título deve ter no máximo 200 caracteres.",
			),
		).toBeVisible();
		expect(
			within(form).getByText("O resumo deve ter no máximo 500 caracteres."),
		).toBeVisible();
		expect(within(form).getByText("Informe um número inteiro.")).toBeVisible();
		expect(positionInput).toHaveValue(null);

		await user.type(positionInput, "-1");
		expect(
			await within(form).findByText("A posição não pode ser negativa."),
		).toBeVisible();

		await user.clear(positionInput);
		await user.type(positionInput, "1.5");
		expect(
			await within(form).findByText("Informe um número inteiro."),
		).toBeVisible();
		expect(requestsTo(fetchMock, CREATE_MODULE_ROUTE)).toHaveLength(0);
	});

	it("trava o envio enquanto salva e, depois de criado, segue no formulário como edição com a área de anexos", async () => {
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
		const { user, form } = await openCreateForm();
		expect(
			within(form).getByText(
				"Salve o conteúdo para adicionar a capa e os anexos.",
			),
		).toBeInTheDocument();

		await fillRequiredFields(user, form);
		await user.type(
			within(form).getByLabelText("Resumo"),
			"Três minutos de pausa.",
		);
		await user.type(
			within(form).getByLabelText("Conteúdo (Markdown)"),
			"Inspire e expire.",
		);
		await chooseVisibility(user, form, "Publicado");
		await openAdvanced(user, form);
		const positionInput = within(form).getByLabelText("Posição");
		await user.clear(positionInput);
		await user.type(positionInput, "2");
		await user.click(saveButton(form));

		expect(
			await within(form).findByRole("button", { name: "Salvando…" }),
		).toBeDisabled();
		expect(
			within(form).getByRole("button", { name: "Cancelar" }),
		).toBeDisabled();

		created = true;
		pendingCreate.resolve(jsonResponse(201, NEW_MODULE));

		expect(
			await within(form).findByText(
				"Conteúdo Respiração guiada cadastrado. Agora você pode adicionar a capa e os anexos.",
			),
		).toBeInTheDocument();
		expect(form).toHaveAccessibleName("Editar conteúdo");
		// Verde na edição, como no frame.
		expect(visibilitySelect(form)).toHaveClass("bg-primary");
		expect(requestsTo(fetchMock, CREATE_MODULE_ROUTE)[0].body).toEqual({
			title: "Respiração guiada",
			summary: "Três minutos de pausa.",
			body: "Inspire e expire.",
			link_title: "",
			link_url: "",
			category: CATEGORY_BREATHING.id,
			is_published: true,
			position: 2,
		});
		expect(within(form).getByLabelText("Adicionar anexo/imagem")).toBeEnabled();
		expect(
			await within(form).findByText("Nenhum anexo enviado ainda."),
		).toBeInTheDocument();
		expect(
			within(form).queryByText(
				"Salve o conteúdo para adicionar a capa e os anexos.",
			),
		).not.toBeInTheDocument();

		// Salvar de novo edita o conteúdo recém-criado em vez de criar outro.
		await user.click(saveButton(form));

		await waitFor(() => expect(form).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, CREATE_MODULE_ROUTE)).toHaveLength(1);
		expect(requestsTo(fetchMock, UPDATE_NEW)).toHaveLength(1);
		expect(await moduleRow("Respiração guiada")).toBeInTheDocument();
		expect(
			screen.getByText("Conteúdo Respiração guiada atualizado."),
		).toBeInTheDocument();
	});

	it("depois de cadastrar, cancelar volta para a lista já com o conteúdo novo", async () => {
		let created = false;
		const { fetchMock } = openWellbeingPage({
			...categoriesList,
			[MODULES_ROUTE]: () =>
				jsonResponse(200, pageOf(created ? [NEW_MODULE] : [])),
			[CREATE_MODULE_ROUTE]: () => {
				created = true;
				return jsonResponse(201, NEW_MODULE);
			},
			[GET_NEW]: () => jsonResponse(200, NEW_MODULE),
		});
		const { user, form } = await openCreateForm();

		await fillRequiredFields(user, form);
		await user.click(saveButton(form));
		await within(form).findByText(/cadastrado/);
		await user.click(within(form).getByRole("button", { name: "Cancelar" }));

		expect(await moduleRow("Respiração guiada")).toBeInTheDocument();
		expect(requestsTo(fetchMock, UPDATE_NEW)).toHaveLength(0);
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
		const { user, form } = await openCreateForm();

		await fillRequiredFields(user, form);
		await user.click(saveButton(form));

		const message = await within(form).findByText(
			"Certifique-se de que este campo não tenha mais de 200 caracteres.",
		);
		const titleInput = within(form).getByLabelText("Título");
		expect(titleInput).toHaveAttribute("aria-invalid", "true");
		expect(titleInput).toHaveAttribute("aria-describedby", message.id);
		expect(within(form).queryByRole("alert")).not.toBeInTheDocument();
		expect(saveButton(form)).toBeEnabled();
		// Sem conteúdo salvo, o formulário continua sendo de cadastro.
		expect(form).toHaveAccessibleName("Cadastro de conteúdo");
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
		const { user, form } = await openCreateForm();

		await fillRequiredFields(user, form);
		await user.click(saveButton(form));

		expect(await within(form).findByRole("alert")).toHaveTextContent(
			"Muitas requisições. Tente novamente mais tarde.",
		);
		expect(within(form).getByLabelText("Título")).toHaveAttribute(
			"aria-invalid",
			"false",
		);
	});

	it("enquanto as categorias carregam, mostra skeleton no lugar dos campos e permite voltar", async () => {
		const pendingCategories = deferredResponse();
		openWellbeingPage({
			[MODULES_ROUTE]: () => jsonResponse(200, TWO_MODULES),
			[CATEGORIES_ROUTE]: () => pendingCategories.promise,
		});
		const { user, form } = await openCreateForm();

		expect(
			within(form).getByText("Carregando categorias…"),
		).toBeInTheDocument();
		expect(form.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(2);
		expect(within(form).queryByLabelText("Título")).not.toBeInTheDocument();
		expect(
			within(form).getByRole("button", { name: "Voltar para a lista" }),
		).toBeEnabled();

		pendingCategories.resolve(jsonResponse(200, pageOf([CATEGORY_SLEEP])));

		expect(await within(form).findByLabelText("Título")).toBeInTheDocument();
		expect(form.querySelector('[data-slot="skeleton"]')).toBeNull();
		expect(
			within(form).queryByRole("button", { name: "Voltar para a lista" }),
		).not.toBeInTheDocument();

		await user.click(within(form).getByRole("button", { name: "Cancelar" }));
		expect(await listRegion()).toBeInTheDocument();
	});

	it("em erro ao carregar as categorias, permite tentar novamente", async () => {
		let attempts = 0;
		openWellbeingPage({
			[MODULES_ROUTE]: () => jsonResponse(200, TWO_MODULES),
			[CATEGORIES_ROUTE]: () => {
				attempts += 1;
				// Falham a busca da tela e a que o formulário refaz ao abrir.
				return attempts <= 2
					? errorResponse(403, "FORBIDDEN", "Você não tem permissão.")
					: jsonResponse(200, pageOf([CATEGORY_SLEEP]));
			},
		});
		await screen.findByRole("alert");
		const { user, form } = await openCreateForm();

		expect(await within(form).findByRole("alert")).toHaveTextContent(
			"Você não tem permissão.",
		);
		expect(within(form).queryByLabelText("Título")).not.toBeInTheDocument();

		await user.click(
			within(form).getByRole("button", { name: "Tentar novamente" }),
		);

		expect(await within(form).findByLabelText("Título")).toBeInTheDocument();
		expect(within(form).queryByRole("alert")).not.toBeInTheDocument();
	});

	it("sem nenhuma categoria, explica por que não dá para cadastrar e deixa voltar para a lista", async () => {
		openWellbeingPage({
			[MODULES_ROUTE]: () => jsonResponse(200, pageOf([])),
			[CATEGORIES_ROUTE]: () => jsonResponse(200, pageOf([])),
		});
		const { user, form } = await openCreateForm();

		expect(
			await within(form).findByText(
				"Nenhuma categoria de bem-estar cadastrada. O conteúdo precisa de uma categoria para ser salvo.",
			),
		).toBeInTheDocument();
		expect(within(form).queryByLabelText("Título")).not.toBeInTheDocument();
		expect(
			within(form).queryByRole("button", { name: "Salvar" }),
		).not.toBeInTheDocument();

		await user.click(
			within(form).getByRole("button", { name: "Voltar para a lista" }),
		);

		expect(await listRegion()).toBeInTheDocument();
	});

	it("cancelar volta para a lista sem salvar e leva o foco para ela", async () => {
		const { fetchMock } = openWellbeingPage(listOf());
		const { user, form } = await openCreateForm();

		await user.type(await within(form).findByLabelText("Título"), "Teste");
		await user.click(within(form).getByRole("button", { name: "Cancelar" }));

		const list = await listRegion();
		expect(form).not.toBeInTheDocument();
		expect(requestsTo(fetchMock, CREATE_MODULE_ROUTE)).toHaveLength(0);
		expect(list.parentElement).toHaveFocus();

		await user.click(
			screen.getByRole("button", { name: "Cadastrar conteúdo" }),
		);
		expect(await screen.findByLabelText("Título")).toHaveValue("");
	});
});

describe("rota /wellbeing — editar", () => {
	it("abre com os dados atuais do conteúdo e a área de anexos", async () => {
		openWellbeingPage({ ...listOf(), ...publishedDetail });

		const { user, form } = await openEditForm();

		expect(
			screen.queryByRole("region", { name: "Lista de conteúdo" }),
		).not.toBeInTheDocument();
		expect(within(form).getByLabelText("Título")).toHaveValue(
			"Higiene do sono",
		);
		expect(within(form).getByLabelText("Resumo")).toHaveValue(
			"Hábitos para dormir melhor.",
		);
		expect(within(form).getByLabelText("Conteúdo (Markdown)")).toHaveValue(
			"# Higiene do sono\n\nDurma bem.",
		);
		expect(categoryOption(form, "Sono")).toBeChecked();
		expect(categoryOption(form, "Respiração")).not.toBeChecked();
		expect(visibilitySelect(form)).toHaveTextContent("Publicado");
		expect(visibilitySelect(form)).toHaveClass("bg-primary");
		await openAdvanced(user, form);
		expect(within(form).getByLabelText("Posição")).toHaveValue(0);
		expect(within(form).getByLabelText("Adicionar anexo/imagem")).toBeEnabled();
	});

	it("salva as alterações, volta para a lista atualizada e confirma", async () => {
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
		const { user, form } = await openEditForm();

		const titleInput = within(form).getByLabelText("Título");
		await user.clear(titleInput);
		await user.type(titleInput, "Sono reparador");
		await user.click(categoryOption(form, "Respiração"));
		await chooseVisibility(user, form, "Rascunho");
		await user.click(saveButton(form));

		await waitFor(() => expect(form).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, UPDATE_PUBLISHED)[0].body).toEqual({
			title: "Sono reparador",
			summary: "Hábitos para dormir melhor.",
			body: "# Higiene do sono\n\nDurma bem.",
			link_title: "Vídeo: rotina do sono",
			link_url: "https://www.youtube.com/watch?v=sono123",
			category: CATEGORY_BREATHING.id,
			is_published: false,
			position: 0,
		});
		const row = await moduleRow("Sono reparador");
		expect(within(row).getByText("Respiração")).toBeInTheDocument();
		expect(within(row).getByText("Rascunho")).toBeInTheDocument();
		expect(
			screen.getByText("Conteúdo Sono reparador atualizado."),
		).toBeInTheDocument();
	});

	it("a categoria também é escolhida só pelo teclado", async () => {
		const { fetchMock } = openWellbeingPage({
			...listOf(),
			...publishedDetail,
			[UPDATE_PUBLISHED]: () => jsonResponse(200, PUBLISHED_MODULE),
		});
		const { user, form } = await openEditForm();

		categoryOption(form, "Sono").focus();
		// A seta fica pressionada até a opção mudar, como num teclado de verdade.
		await user.keyboard("{ArrowRight>}");
		await waitFor(() =>
			expect(categoryOption(form, "Respiração")).toBeChecked(),
		);
		await user.keyboard("{/ArrowRight}");
		await user.click(saveButton(form));

		await waitFor(() => expect(form).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, UPDATE_PUBLISHED)[0].body).toMatchObject({
			category: CATEGORY_BREATHING.id,
		});
	});

	it("leva o erro de details para o campo e não sai do formulário", async () => {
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
		const { user, form } = await openEditForm();

		await user.click(saveButton(form));

		const message = await within(form).findByText(
			"Certifique-se de que este valor seja maior ou igual a 0.",
		);
		const positionInput = within(form).getByLabelText("Posição");
		expect(positionInput).toHaveAttribute("aria-invalid", "true");
		expect(positionInput).toHaveAttribute("aria-describedby", message.id);
	});

	it("erro do backend em chave que não é campo do formulário vira alerta", async () => {
		openWellbeingPage({
			...listOf(),
			...publishedDetail,
			[UPDATE_PUBLISHED]: () =>
				errorResponse(400, "VALIDATION", "Dados inválidos.", {
					non_field_errors: ["Não foi possível salvar o conteúdo."],
				}),
		});
		const { user, form } = await openEditForm();

		await user.click(saveButton(form));

		expect(await within(form).findByRole("alert")).toHaveTextContent(
			"Não foi possível salvar o conteúdo.",
		);
	});

	it("conteúdo que deixou de existir vira alerta de não encontrado", async () => {
		openWellbeingPage({
			...listOf(),
			...publishedDetail,
			[UPDATE_PUBLISHED]: () =>
				errorResponse(404, "NOT_FOUND", "Recurso não encontrado."),
		});
		const { user, form } = await openEditForm();

		await user.click(saveButton(form));

		expect(await within(form).findByRole("alert")).toHaveTextContent(
			"Recurso não encontrado.",
		);
	});

	it("cancelar volta para a lista sem salvar", async () => {
		const { fetchMock } = openWellbeingPage({
			...listOf(),
			...publishedDetail,
		});
		const { user, form } = await openEditForm();

		await user.click(within(form).getByRole("button", { name: "Cancelar" }));

		expect(await moduleRow("Higiene do sono")).toBeInTheDocument();
		expect(form).not.toBeInTheDocument();
		expect(requestsTo(fetchMock, UPDATE_PUBLISHED)).toHaveLength(0);
	});
});

async function openDeleteDialog(title = "Higiene do sono") {
	const user = userEvent.setup();
	await user.click(
		await screen.findByRole("button", { name: `Excluir ${title}` }),
	);
	const dialog = await screen.findByRole("alertdialog", {
		name: "Excluir conteúdo",
	});
	return { user, dialog };
}

describe("rota /wellbeing — excluir", () => {
	it("pede confirmação com o título do conteúdo antes de excluir, sem pedir senha", async () => {
		const { fetchMock } = openWellbeingPage(listOf());

		const { user, dialog } = await openDeleteDialog();

		expect(dialog).toHaveAccessibleDescription(
			'O conteúdo "Higiene do sono" e os anexos dele serão excluídos. Esta ação não pode ser desfeita.',
		);
		expect(within(dialog).queryByLabelText(/senha/i)).not.toBeInTheDocument();
		const buttons = within(dialog).getAllByRole("button");
		expect(buttons.map((button) => button.textContent)).toEqual([
			"Cancelar",
			"Excluir",
		]);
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
			screen.getByText("Conteúdo Higiene do sono excluído."),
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

	it("ao deletar a única linha de uma página, volta para a página anterior", async () => {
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
			screen.getByText("Conteúdo Pausa para respirar excluído."),
		).toBeInTheDocument();
	});

	it("a confirmação de uma ação some ao abrir o formulário e não volta com a lista", async () => {
		openWellbeingPage({
			...listOf(),
			[DELETE_PUBLISHED]: () => new Response(null, { status: 204 }),
		});
		const { user, dialog } = await openDeleteDialog();
		await user.click(within(dialog).getByRole("button", { name: "Excluir" }));
		await screen.findByText("Conteúdo Higiene do sono excluído.");

		await user.click(
			screen.getByRole("button", { name: "Cadastrar conteúdo" }),
		);
		const form = await screen.findByRole("region", {
			name: "Cadastro de conteúdo",
		});
		await user.click(within(form).getByRole("button", { name: "Cancelar" }));

		await listRegion();
		expect(
			screen.queryByText("Conteúdo Higiene do sono excluído."),
		).not.toBeInTheDocument();
	});
});
