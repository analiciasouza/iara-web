import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type {
	WellbeingCategory,
	WellbeingMedia,
	WellbeingModule,
} from "#/api/wellbeing";
import { jsonResponse } from "./http";
import { openAdminPage, type RouteHandlers } from "./open-admin-page";
import { pageOf } from "./teacher-fixtures";

export const CATEGORIES_ROUTE = "GET /api/v1/wellbeing/categories/";
export const MODULES_ROUTE = "GET /api/v1/wellbeing/modules/";
export const CREATE_MODULE_ROUTE = "POST /api/v1/wellbeing/modules/";
export const CREATE_CATEGORY_ROUTE = "POST /api/v1/wellbeing/categories/";

export function deleteCategoryRoute(id: string) {
	return `DELETE /api/v1/wellbeing/categories/${id}/`;
}

export function updateCategoryRoute(id: string) {
	return `PATCH /api/v1/wellbeing/categories/${id}/`;
}

export function moduleRoute(method: "GET" | "PATCH" | "DELETE", id: string) {
	return `${method} /api/v1/wellbeing/modules/${id}/`;
}

export function uploadMediaRoute(moduleId: string) {
	return `POST /api/v1/wellbeing/modules/${moduleId}/media/`;
}

export function coverRoute(method: "POST" | "DELETE", moduleId: string) {
	return `${method} /api/v1/wellbeing/modules/${moduleId}/cover/`;
}

export function deleteMediaRoute(moduleId: string, mediaId: string) {
	return `DELETE /api/v1/wellbeing/modules/${moduleId}/media/${mediaId}/`;
}

export const CATEGORY_SLEEP: WellbeingCategory = {
	id: "8a6e0f1c-0000-4000-8000-0000000000c1",
	name: "Sono",
	position: 0,
	is_active: true,
	created_at: "2026-01-10T12:00:00Z",
	updated_at: "2026-01-10T12:00:00Z",
};

export const CATEGORY_BREATHING: WellbeingCategory = {
	id: "8a6e0f1c-0000-4000-8000-0000000000c2",
	name: "Respiração",
	position: 1,
	is_active: true,
	created_at: "2026-01-11T12:00:00Z",
	updated_at: "2026-01-11T12:00:00Z",
};

export const PDF_MEDIA: WellbeingMedia = {
	id: "8a6e0f1c-0000-4000-8000-0000000000e1",
	kind: "PDF",
	file: "http://api.test/media/wellbeing/2026/03/guia-do-sono.pdf",
	caption: "Guia do sono",
	position: 0,
	size_bytes: 2_516_582,
	page_count: 8,
	// Meio-dia UTC: a data exibida é a mesma em qualquer fuso.
	created_at: "2026-03-05T12:00:00Z",
	updated_at: "2026-03-05T12:00:00Z",
};

export const IMAGE_MEDIA: WellbeingMedia = {
	id: "8a6e0f1c-0000-4000-8000-0000000000e2",
	kind: "IMAGE",
	file: "http://api.test/media/wellbeing/2026/03/quarto.png",
	caption: "",
	position: 0,
	size_bytes: 348_160,
	page_count: null,
	created_at: "2026-03-06T12:00:00Z",
	updated_at: "2026-03-06T12:00:00Z",
};

export const VIDEO_MEDIA: WellbeingMedia = {
	id: "8a6e0f1c-0000-4000-8000-0000000000e3",
	kind: "VIDEO",
	file: "http://api.test/media/wellbeing/2026/03/alongamento.mp4",
	caption: "Alongamento guiado",
	position: 0,
	size_bytes: 15_728_640,
	page_count: null,
	created_at: "2026-03-07T12:00:00Z",
	updated_at: "2026-03-07T12:00:00Z",
};

export const PUBLISHED_MODULE: WellbeingModule = {
	id: "8a6e0f1c-0000-4000-8000-0000000000d1",
	category: CATEGORY_SLEEP.id,
	title: "Higiene do sono",
	summary: "Hábitos para dormir melhor.",
	body: "# Higiene do sono\n\nDurma bem.",
	link_url: "https://www.youtube.com/watch?v=sono123",
	link_title: "Vídeo: rotina do sono",
	cover: "http://api.test/media/wellbeing/covers/2026/03/sono.jpg",
	is_published: true,
	position: 0,
	media: [PDF_MEDIA],
	created_at: "2026-03-01T12:00:00Z",
	updated_at: "2026-03-01T12:00:00Z",
};

export const DRAFT_MODULE: WellbeingModule = {
	id: "8a6e0f1c-0000-4000-8000-0000000000d2",
	category: CATEGORY_BREATHING.id,
	title: "Pausa para respirar",
	summary: "",
	body: "",
	link_url: "",
	link_title: "",
	cover: null,
	is_published: false,
	position: 3,
	media: [],
	created_at: "2026-03-02T12:00:00Z",
	updated_at: "2026-03-02T12:00:00Z",
};

export const categoriesList = {
	[CATEGORIES_ROUTE]: () =>
		jsonResponse(200, pageOf([CATEGORY_SLEEP, CATEGORY_BREATHING])),
};

/** Abre `/wellbeing` com sessão de admin e só as rotas que o teste declarar. */
export function openWellbeingPage(
	handlers: RouteHandlers,
	path = "/wellbeing",
) {
	return openAdminPage(handlers, path);
}

/** Tabela "Categorias", abaixo da lista de conteúdo. */
export function categoriesTable() {
	return screen.findByRole("table", { name: "Categorias" });
}

/** Linha da tabela de um módulo, pelo título. */
export function moduleRow(title: string) {
	return screen.findByRole("row", { name: new RegExp(title) });
}

/** Abre o cadastro e preenche o mínimo para salvar: título e categoria. */
export async function openFilledCreateForm(title = "Respiração guiada") {
	const user = userEvent.setup();
	await user.click(
		await screen.findByRole("button", { name: "Cadastrar conteúdo" }),
	);
	const form = await screen.findByRole("region", {
		name: "Cadastro de conteúdo",
	});
	await user.type(await within(form).findByLabelText("Título"), title);
	await user.click(within(form).getByRole("radio", { name: "Respiração" }));
	return { user, form };
}

/** Clica em "Salvar" no rodapé do formulário. */
export function clickSave(
	user: ReturnType<typeof userEvent.setup>,
	form: HTMLElement,
) {
	return user.click(within(form).getByRole("button", { name: "Salvar" }));
}

/** Conteúdo recém-cadastrado pelos testes de envio no cadastro. */
export const CREATED_MODULE: WellbeingModule = {
	...DRAFT_MODULE,
	id: "8a6e0f1c-0000-4000-8000-0000000000db",
	title: "Respiração guiada",
	media: [],
};

/** Escolhe uma opção do select "Tipo de material". */
export async function chooseMaterial(
	user: ReturnType<typeof userEvent.setup>,
	form: HTMLElement,
	option: string,
) {
	await user.click(
		within(form).getByRole("combobox", { name: "Tipo de material" }),
	);
	await user.click(await screen.findByRole("option", { name: option }));
}
