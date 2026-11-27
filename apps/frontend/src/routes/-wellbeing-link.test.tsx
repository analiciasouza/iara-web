import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { WellbeingModule } from "#/api/wellbeing";
import { errorResponse, jsonResponse, requestsTo } from "#/test/http";
import { pageOf } from "#/test/teacher-fixtures";
import {
	CATEGORY_BREATHING,
	CREATE_MODULE_ROUTE,
	categoriesList,
	chooseMaterial,
	DRAFT_MODULE,
	MODULES_ROUTE,
	moduleRoute,
	openWellbeingPage,
	PUBLISHED_MODULE,
} from "#/test/wellbeing-fixtures";

vi.mock("@tanstack/react-devtools", () => ({ TanStackDevtools: () => null }));

const LINK_HINT = "Ex.: vídeo do YouTube. Use https://";
const GET_PUBLISHED = moduleRoute("GET", PUBLISHED_MODULE.id);
const UPDATE_PUBLISHED = moduleRoute("PATCH", PUBLISHED_MODULE.id);

const NEW_MODULE: WellbeingModule = {
	...DRAFT_MODULE,
	id: "8a6e0f1c-0000-4000-8000-0000000000da",
	title: "Respiração guiada",
	link_url: "https://www.youtube.com/watch?v=respira1",
	link_title: "Vídeo: respiração 4-7-8",
	media: [],
};

const listHandlers = {
	...categoriesList,
	[MODULES_ROUTE]: () => jsonResponse(200, pageOf([PUBLISHED_MODULE])),
	[GET_PUBLISHED]: () => jsonResponse(200, PUBLISHED_MODULE),
};

type User = ReturnType<typeof userEvent.setup>;

async function openCreateForm() {
	const user = userEvent.setup();
	await user.click(
		await screen.findByRole("button", { name: "Cadastrar conteúdo" }),
	);
	const form = await screen.findByRole("region", {
		name: "Cadastro de conteúdo",
	});
	await user.type(
		await within(form).findByLabelText("Título"),
		"Respiração guiada",
	);
	await user.click(within(form).getByRole("radio", { name: "Respiração" }));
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

function materialSelect(form: HTMLElement) {
	return within(form).getByRole("combobox", { name: "Tipo de material" });
}

function linkTitleInput(form: HTMLElement) {
	return within(form).getByLabelText("Título do link");
}

function linkUrlInput(form: HTMLElement) {
	return within(form).getByLabelText("Link (URL)");
}

async function replaceText(user: User, input: HTMLElement, text: string) {
	await user.clear(input);
	if (text) {
		await user.type(input, text);
	}
}

function save(user: User, form: HTMLElement) {
	return user.click(within(form).getByRole("button", { name: "Salvar" }));
}

function savedLink(form: HTMLElement, title: string) {
	return within(form).findByRole("link", {
		name: `${title} (abre em nova aba)`,
	});
}

describe("rota /wellbeing — link externo do conteúdo", () => {
	it("cadastra com link escolhendo o tipo Link e volta para a lista", async () => {
		const { fetchMock } = openWellbeingPage({
			...categoriesList,
			[MODULES_ROUTE]: () => jsonResponse(200, pageOf([])),
			[CREATE_MODULE_ROUTE]: () => jsonResponse(201, NEW_MODULE),
		});
		const { user, form } = await openCreateForm();
		// Os campos do link só aparecem com o tipo "Link".
		expect(within(form).queryByLabelText("Link (URL)")).not.toBeInTheDocument();

		await chooseMaterial(user, form, "Link");
		expect(materialSelect(form)).toHaveTextContent("Link");
		expect(within(form).queryByText(/Link salvo/)).not.toBeInTheDocument();
		await user.type(linkTitleInput(form), "  Vídeo: respiração 4-7-8 ");
		await user.type(
			linkUrlInput(form),
			" https://www.youtube.com/watch?v=respira1",
		);
		await save(user, form);

		await waitFor(() => expect(form).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, CREATE_MODULE_ROUTE)[0].body).toMatchObject({
			title: "Respiração guiada",
			category: CATEGORY_BREATHING.id,
			link_title: "Vídeo: respiração 4-7-8",
			link_url: "https://www.youtube.com/watch?v=respira1",
		});
	});

	it("na edição, abre no tipo Trocar link, com o link atual nos campos e o link salvo", async () => {
		openWellbeingPage(listHandlers);
		const { user, form } = await openEditForm();

		// Link segue único por conteúdo: com link salvo, a opção vira "Trocar link".
		expect(materialSelect(form)).toHaveTextContent("Trocar link");
		expect(linkTitleInput(form)).toHaveValue(PUBLISHED_MODULE.link_title);
		const urlInput = linkUrlInput(form);
		expect(urlInput).toHaveValue(PUBLISHED_MODULE.link_url);
		expect(urlInput).toHaveAccessibleDescription(LINK_HINT);
		const link = await savedLink(form, PUBLISHED_MODULE.link_title);
		expect(link).toHaveAttribute("href", PUBLISHED_MODULE.link_url);
		expect(link).toHaveAttribute("target", "_blank");
		expect(link).toHaveAttribute("rel", "noopener noreferrer");

		await user.click(materialSelect(form));
		expect(
			await screen.findByRole("option", { name: "Trocar link" }),
		).toBeInTheDocument();
		expect(
			screen.queryByRole("option", { name: "Link" }),
		).not.toBeInTheDocument();
	});

	it("conteúdo sem link abre sem tipo escolhido e sem link salvo", async () => {
		openWellbeingPage({
			...categoriesList,
			[MODULES_ROUTE]: () => jsonResponse(200, pageOf([DRAFT_MODULE])),
			[moduleRoute("GET", DRAFT_MODULE.id)]: () =>
				jsonResponse(200, DRAFT_MODULE),
		});
		const user = userEvent.setup();
		await user.click(
			await screen.findByRole("button", {
				name: `Editar ${DRAFT_MODULE.title}`,
			}),
		);
		const form = await screen.findByRole("region", { name: "Editar conteúdo" });

		expect(materialSelect(form)).toHaveTextContent("Selecione o tipo");
		await chooseMaterial(user, form, "Link");
		expect(linkUrlInput(form)).toHaveValue("");
		expect(within(form).queryByText(/Link salvo/)).not.toBeInTheDocument();
	});

	it("erro num campo do link volta ao tipo Link, com a mensagem visível", async () => {
		openWellbeingPage({
			...categoriesList,
			[MODULES_ROUTE]: () => jsonResponse(200, pageOf([])),
		});
		const { user, form } = await openCreateForm();
		await chooseMaterial(user, form, "Link");
		await user.type(linkUrlInput(form), "https://www.youtube.com/watch?v=x");
		await chooseMaterial(user, form, "PDF");
		expect(within(form).queryByLabelText("Link (URL)")).not.toBeInTheDocument();

		await save(user, form);

		expect(
			await within(form).findByText("Informe o título do link."),
		).toBeVisible();
		expect(materialSelect(form)).toHaveTextContent("Link");
	});

	it("na edição, troca o link e envia os dois campos no PATCH", async () => {
		const { fetchMock } = openWellbeingPage({
			...listHandlers,
			[UPDATE_PUBLISHED]: () => jsonResponse(200, PUBLISHED_MODULE),
		});
		const { user, form } = await openEditForm();

		await replaceText(user, linkTitleInput(form), "Meditação guiada");
		await replaceText(user, linkUrlInput(form), "https://vimeo.com/123456789");
		await save(user, form);

		await waitFor(() => expect(form).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, UPDATE_PUBLISHED)[0].body).toMatchObject({
			link_title: "Meditação guiada",
			link_url: "https://vimeo.com/123456789",
		});
	});

	it("na edição, esvaziar os dois campos remove o link", async () => {
		const { fetchMock } = openWellbeingPage({
			...listHandlers,
			[UPDATE_PUBLISHED]: () =>
				jsonResponse(200, {
					...PUBLISHED_MODULE,
					link_url: "",
					link_title: "",
				}),
		});
		const { user, form } = await openEditForm();

		await user.clear(linkTitleInput(form));
		await user.clear(linkUrlInput(form));
		await save(user, form);

		await waitFor(() => expect(form).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, UPDATE_PUBLISHED)[0].body).toMatchObject({
			link_title: "",
			link_url: "",
		});
	});

	it("recusa no cliente link que não é https, sem chamar o backend", async () => {
		const { fetchMock } = openWellbeingPage(listHandlers);
		const { user, form } = await openEditForm();
		const urlInput = linkUrlInput(form);

		await replaceText(user, urlInput, "http://www.youtube.com/watch?v=x");
		await save(user, form);

		const message = await within(form).findByText(
			"O link deve começar com https://.",
		);
		expect(urlInput).toHaveAttribute("aria-invalid", "true");
		expect(urlInput.getAttribute("aria-describedby")).toContain(message.id);
		// O erro de https vem sozinho: a regra do título espera a URL ser válida.
		expect(
			within(form).queryByText("Informe o título do link."),
		).not.toBeInTheDocument();
		expect(requestsTo(fetchMock, UPDATE_PUBLISHED)).toHaveLength(0);
	});

	it("exige o título quando há link, junto dos erros dos outros campos", async () => {
		const { fetchMock } = openWellbeingPage(listHandlers);
		const { user, form } = await openEditForm();

		await user.clear(within(form).getByLabelText("Título"));
		await user.clear(linkTitleInput(form));
		await save(user, form);

		expect(
			await within(form).findByText("Informe o título do link."),
		).toBeVisible();
		expect(within(form).getByText("Informe o título.")).toBeVisible();
		expect(linkTitleInput(form)).toHaveAttribute("aria-invalid", "true");
		expect(requestsTo(fetchMock, UPDATE_PUBLISHED)).toHaveLength(0);
	});

	it("recusa título sem link", async () => {
		const { fetchMock } = openWellbeingPage(listHandlers);
		const { user, form } = await openEditForm();

		await user.clear(linkUrlInput(form));
		await save(user, form);

		expect(
			await within(form).findByText(
				"O título só pode ser preenchido junto com o link.",
			),
		).toBeVisible();
		expect(requestsTo(fetchMock, UPDATE_PUBLISHED)).toHaveLength(0);
	});

	it("espelha os limites de tamanho do backend", async () => {
		const { fetchMock } = openWellbeingPage(listHandlers);
		const { user, form } = await openEditForm();

		await user.clear(linkTitleInput(form));
		await user.click(linkTitleInput(form));
		await user.paste("t".repeat(201));
		await user.clear(linkUrlInput(form));
		await user.click(linkUrlInput(form));
		await user.paste(`https://exemplo.com/${"a".repeat(481)}`);
		await save(user, form);

		expect(
			await within(form).findByText(
				"O título do link deve ter no máximo 200 caracteres.",
			),
		).toBeVisible();
		expect(
			within(form).getByText("O link deve ter no máximo 500 caracteres."),
		).toBeVisible();
		expect(requestsTo(fetchMock, UPDATE_PUBLISHED)).toHaveLength(0);
	});

	it("leva o erro do backend em link_url para o campo de URL", async () => {
		openWellbeingPage({
			...listHandlers,
			[UPDATE_PUBLISHED]: () =>
				errorResponse(400, "VALIDATION", "Dados inválidos.", {
					link_url: ["O link deve apontar para um endereço público."],
				}),
		});
		const { user, form } = await openEditForm();

		await replaceText(user, linkUrlInput(form), "https://localhost/video");
		await save(user, form);

		const message = await within(form).findByText(
			"O link deve apontar para um endereço público.",
		);
		const urlInput = linkUrlInput(form);
		expect(urlInput).toHaveAttribute("aria-invalid", "true");
		expect(urlInput.getAttribute("aria-describedby")).toContain(message.id);
		expect(within(form).queryByRole("alert")).not.toBeInTheDocument();
	});
});
