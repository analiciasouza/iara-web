import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
	deferredResponse,
	errorResponse,
	jsonResponse,
	requestsTo,
} from "#/test/http";
import { pageOf } from "#/test/teacher-fixtures";
import {
	CREATE_MODULE_ROUTE,
	CREATED_MODULE,
	categoriesList,
	chooseMaterial,
	clickSave,
	coverRoute,
	MODULES_ROUTE,
	moduleRoute,
	openFilledCreateForm,
	openWellbeingPage,
	PUBLISHED_MODULE,
} from "#/test/wellbeing-fixtures";

vi.mock("@tanstack/react-devtools", () => ({ TanStackDevtools: () => null }));

const MODULE_ID = PUBLISHED_MODULE.id;
const GET_MODULE = moduleRoute("GET", MODULE_ID);
const SET_COVER = coverRoute("POST", MODULE_ID);
const REMOVE_COVER = coverRoute("DELETE", MODULE_ID);

const COVER_URL = "http://api.test/media/wellbeing/covers/2026/10/nova.png";
const COVER_HINT =
	"Arraste ou clique para escolher. JPEG, PNG ou WebP até 5 MB, de preferência 16:9. A capa é enviada ao salvar.";
const UPDATE_MODULE = moduleRoute("PATCH", MODULE_ID);
const SET_CREATED_COVER = coverRoute("POST", CREATED_MODULE.id);
const COVER_FILE = new File(["png"], "nova.png", { type: "image/png" });

/** Backend em memória: a capa enviada ou removida reflete no detalhe do módulo. */
function coverBackend(initialCover: string | null) {
	const state = { cover: initialCover };
	const currentModule = () => ({ ...PUBLISHED_MODULE, cover: state.cover });
	return {
		state,
		currentModule,
		handlers: {
			...categoriesList,
			[MODULES_ROUTE]: () => jsonResponse(200, pageOf([currentModule()])),
			[GET_MODULE]: () => jsonResponse(200, currentModule()),
			[UPDATE_MODULE]: () => jsonResponse(200, currentModule()),
		},
	};
}

async function openEditForm() {
	const user = userEvent.setup();
	await user.click(
		await screen.findByRole("button", { name: "Editar Higiene do sono" }),
	);
	const form = await screen.findByRole("region", { name: "Editar conteúdo" });
	const coverSection = within(form).getByRole("region", { name: "Capa" });
	return { user, form, coverSection };
}

function dropFile(input: HTMLElement, file: File) {
	fireEvent.drop(input, { dataTransfer: { files: [file] } });
}

describe("rota /wellbeing — capa do conteúdo", () => {
	it("sem capa, diz o efeito no app e oferece a escolha com os limites", async () => {
		const { handlers } = coverBackend(null);
		openWellbeingPage(handlers);
		const { coverSection } = await openEditForm();

		expect(
			await within(coverSection).findByText(
				"Sem capa: o card aparece sem imagem no app.",
			),
		).toBeInTheDocument();
		const input = within(coverSection).getByLabelText("Adicionar capa");
		expect(input).toHaveAttribute("accept", "image/jpeg,image/png,image/webp");
		expect(input).not.toHaveAttribute("multiple");
		expect(input).toHaveAccessibleDescription(COVER_HINT);
	});

	it("com capa, mostra a prévia com a URL da API, a troca e a remoção", async () => {
		const { handlers } = coverBackend(PUBLISHED_MODULE.cover);
		openWellbeingPage(handlers);
		const { coverSection } = await openEditForm();

		expect(
			await within(coverSection).findByRole("img", {
				name: "Capa atual do conteúdo",
			}),
		).toHaveAttribute("src", PUBLISHED_MODULE.cover);
		expect(within(coverSection).getByLabelText("Trocar capa")).toBeEnabled();
		expect(
			within(coverSection).getByRole("button", { name: "Remover capa" }),
		).toBeEnabled();
		expect(
			within(coverSection).queryByText(/Sem capa/),
		).not.toBeInTheDocument();
	});

	it("enquanto o módulo carrega, mostra o skeleton da capa", async () => {
		const pendingModule = deferredResponse();
		const { handlers, currentModule } = coverBackend(PUBLISHED_MODULE.cover);
		openWellbeingPage({
			...handlers,
			[GET_MODULE]: () => pendingModule.promise,
		});
		const { coverSection } = await openEditForm();

		expect(
			within(coverSection).getByText("Carregando capa…"),
		).toBeInTheDocument();
		expect(
			coverSection.querySelector('[data-slot="skeleton"]'),
		).toBeInTheDocument();
		expect(
			within(coverSection).queryByText(/Sem capa/),
		).not.toBeInTheDocument();

		pendingModule.resolve(jsonResponse(200, currentModule()));

		await within(coverSection).findByRole("img", {
			name: "Capa atual do conteúdo",
		});
		expect(coverSection.querySelector('[data-slot="skeleton"]')).toBeNull();
	});

	it("escolher a capa não envia: mostra a prévia local, que pode ser descartada", async () => {
		const { handlers } = coverBackend(null);
		const { fetchMock } = openWellbeingPage(handlers);
		const { user, coverSection } = await openEditForm();
		await within(coverSection).findByText(/Sem capa/);

		await user.upload(
			within(coverSection).getByLabelText("Adicionar capa"),
			COVER_FILE,
		);

		expect(
			within(coverSection).getByRole("img", {
				name: "Nova capa, enviada ao salvar",
			}),
		).toHaveAttribute("src", "blob:nova.png");
		expect(within(coverSection).getByText("nova.png")).toBeInTheDocument();
		expect(within(coverSection).getByText("Enviada ao salvar.")).toBeVisible();
		expect(within(coverSection).getByLabelText("Trocar capa")).toBeEnabled();
		expect(
			within(coverSection).queryByText(/Sem capa/),
		).not.toBeInTheDocument();
		expect(requestsTo(fetchMock, SET_COVER)).toHaveLength(0);

		await user.click(
			within(coverSection).getByRole("button", {
				name: "Descartar nova capa",
			}),
		);

		expect(within(coverSection).queryByRole("img")).not.toBeInTheDocument();
		expect(within(coverSection).getByText(/Sem capa/)).toBeInTheDocument();
		expect(within(coverSection).getByLabelText("Adicionar capa")).toBeEnabled();
	});

	it.each([
		[
			new File(["gif"], "anima.gif", { type: "image/gif" }),
			"A capa deve ser uma imagem JPEG, PNG ou WebP.",
		],
		[
			(() => {
				const file = new File(["x"], "grande.jpg", { type: "image/jpeg" });
				Object.defineProperty(file, "size", { value: 5 * 1024 * 1024 + 1 });
				return file;
			})(),
			"A capa deve ter no máximo 5 MB.",
		],
	])("recusa %s na escolha, sem guardar a capa", async (file, message) => {
		const { handlers } = coverBackend(null);
		openWellbeingPage(handlers);
		const { coverSection } = await openEditForm();
		const input = await within(coverSection).findByLabelText("Adicionar capa");

		dropFile(input, file);

		expect(await within(coverSection).findByRole("alert")).toHaveTextContent(
			message,
		);
		expect(input).toHaveAttribute("aria-invalid", "true");
		expect(within(coverSection).queryByRole("img")).not.toBeInTheDocument();

		// A próxima escolha válida limpa o erro.
		dropFile(input, COVER_FILE);
		expect(within(coverSection).queryByRole("alert")).not.toBeInTheDocument();
		expect(within(coverSection).getByText("nova.png")).toBeInTheDocument();
	});
});

describe("rota /wellbeing — capa enviada no Salvar", () => {
	it("no cadastro, salva o conteúdo e depois envia a capa em multipart, com progresso", async () => {
		const pendingUpload = deferredResponse();
		let created = false;
		const { fetchMock } = openWellbeingPage({
			...categoriesList,
			[MODULES_ROUTE]: () =>
				jsonResponse(200, pageOf(created ? [CREATED_MODULE] : [])),
			[CREATE_MODULE_ROUTE]: () => {
				created = true;
				return jsonResponse(201, CREATED_MODULE);
			},
			[SET_CREATED_COVER]: () => pendingUpload.promise,
		});
		const { user, form } = await openFilledCreateForm();
		const coverSection = within(form).getByRole("region", { name: "Capa" });

		await user.upload(
			within(coverSection).getByLabelText("Adicionar capa"),
			COVER_FILE,
		);
		await clickSave(user, form);

		expect(
			await within(form).findByRole("progressbar", {
				name: "Enviando nova.png…",
			}),
		).toBeInTheDocument();
		expect(
			within(form).getByRole("button", { name: "Enviando…" }),
		).toBeDisabled();
		expect(
			within(coverSection).getByRole("button", {
				name: "Descartar nova capa",
			}),
		).toBeDisabled();
		expect(requestsTo(fetchMock, CREATE_MODULE_ROUTE)).toHaveLength(1);

		pendingUpload.resolve(
			jsonResponse(200, { ...CREATED_MODULE, cover: COVER_URL }),
		);

		await waitFor(() => expect(form).not.toBeInTheDocument());
		expect(
			screen.getByText("Conteúdo Respiração guiada cadastrado."),
		).toBeInTheDocument();
		const [request] = requestsTo(fetchMock, SET_CREATED_COVER);
		const body = request.body as FormData;
		expect([...body.keys()]).toEqual(["cover"]);
		expect(body.get("cover")).toBe(COVER_FILE);
	});

	it("na edição, a capa nova também só sobe no Salvar, depois do PATCH", async () => {
		const { handlers } = coverBackend(PUBLISHED_MODULE.cover);
		const { fetchMock } = openWellbeingPage({
			...handlers,
			[SET_COVER]: () => jsonResponse(200, PUBLISHED_MODULE),
		});
		const { user, form, coverSection } = await openEditForm();

		await user.upload(
			await within(coverSection).findByLabelText("Trocar capa"),
			COVER_FILE,
		);
		expect(requestsTo(fetchMock, SET_COVER)).toHaveLength(0);
		await clickSave(user, form);

		await waitFor(() => expect(form).not.toBeInTheDocument());
		const routes = fetchMock.mock.calls.map(
			([input, init]) =>
				`${init?.method ?? "GET"} ${new URL(String(input)).pathname}`,
		);
		expect(routes.indexOf(SET_COVER)).toBeGreaterThan(
			routes.indexOf(UPDATE_MODULE),
		);
		expect(
			screen.getByText("Conteúdo Higiene do sono atualizado."),
		).toBeInTheDocument();
	});

	it("no tipo de material Imagem, a seção da capa some e volta nos outros tipos", async () => {
		const { handlers } = coverBackend(null);
		openWellbeingPage(handlers);
		const { user, form } = await openEditForm();

		await chooseMaterial(user, form, "Imagem");
		expect(
			within(form).queryByRole("region", { name: "Capa" }),
		).not.toBeInTheDocument();

		await chooseMaterial(user, form, "PDF");
		expect(
			within(form).getByRole("region", { name: "Capa" }),
		).toBeInTheDocument();
	});

	it("escolher Imagem descarta a capa ainda não enviada: o Salvar não a envia", async () => {
		const { handlers } = coverBackend(null);
		const { fetchMock } = openWellbeingPage(handlers);
		const { user, form, coverSection } = await openEditForm();
		await user.upload(
			await within(coverSection).findByLabelText("Adicionar capa"),
			COVER_FILE,
		);

		await chooseMaterial(user, form, "Imagem");
		await chooseMaterial(user, form, "PDF");
		const reopened = within(form).getByRole("region", { name: "Capa" });
		expect(within(reopened).queryByText("nova.png")).not.toBeInTheDocument();

		await chooseMaterial(user, form, "Imagem");
		await clickSave(user, form);

		await waitFor(() => expect(form).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, UPDATE_MODULE)).toHaveLength(1);
		expect(requestsTo(fetchMock, SET_COVER)).toHaveLength(0);
	});

	it("recusa da capa deixa o conteúdo salvo, o formulário em edição e a capa para tentar de novo", async () => {
		let attempts = 0;
		let created = false;
		const { fetchMock } = openWellbeingPage({
			...categoriesList,
			[MODULES_ROUTE]: () =>
				jsonResponse(200, pageOf(created ? [CREATED_MODULE] : [])),
			[CREATE_MODULE_ROUTE]: () => {
				created = true;
				return jsonResponse(201, CREATED_MODULE);
			},
			[moduleRoute("GET", CREATED_MODULE.id)]: () =>
				jsonResponse(200, CREATED_MODULE),
			[moduleRoute("PATCH", CREATED_MODULE.id)]: () =>
				jsonResponse(200, CREATED_MODULE),
			[SET_CREATED_COVER]: () => {
				attempts += 1;
				return attempts === 1
					? errorResponse(400, "VALIDATION", "Dados inválidos.", {
							cover: ["Envie uma imagem válida."],
						})
					: jsonResponse(200, { ...CREATED_MODULE, cover: COVER_URL });
			},
		});
		const { user, form } = await openFilledCreateForm();
		await user.upload(
			within(form).getByLabelText("Adicionar capa"),
			COVER_FILE,
		);
		await clickSave(user, form);

		expect(await within(form).findByRole("alert")).toHaveTextContent(
			"Conteúdo Respiração guiada cadastrado, mas 1 arquivo não foi enviado. Confira o motivo junto do arquivo e salve de novo para tentar outra vez.",
		);
		expect(form).toHaveAccessibleName("Editar conteúdo");
		const coverSection = within(form).getByRole("region", { name: "Capa" });
		expect(
			within(coverSection).getByText("Não enviada: Envie uma imagem válida."),
		).toBeInTheDocument();
		expect(
			within(coverSection).getByRole("button", { name: "Descartar nova capa" }),
		).toHaveAccessibleDescription("Não enviada: Envie uma imagem válida.");

		// Salvar de novo edita o conteúdo já criado e tenta só a capa.
		await clickSave(user, form);

		await waitFor(() => expect(form).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, CREATE_MODULE_ROUTE)).toHaveLength(1);
		expect(
			requestsTo(fetchMock, moduleRoute("PATCH", CREATED_MODULE.id)),
		).toHaveLength(1);
		expect(requestsTo(fetchMock, SET_CREATED_COVER)).toHaveLength(2);
		expect(
			screen.getByText("Conteúdo Respiração guiada atualizado."),
		).toBeInTheDocument();
	});
});

describe("rota /wellbeing — remover capa", () => {
	async function openRemoveDialog() {
		const opened = await openEditForm();
		await opened.user.click(
			await within(opened.coverSection).findByRole("button", {
				name: "Remover capa",
			}),
		);
		const confirmation = await screen.findByRole("alertdialog", {
			name: "Remover capa",
		});
		return { ...opened, confirmation };
	}

	it("pede confirmação e cancelar não chama a API", async () => {
		const { handlers } = coverBackend(PUBLISHED_MODULE.cover);
		const { fetchMock } = openWellbeingPage(handlers);
		const { user, form, confirmation } = await openRemoveDialog();

		expect(confirmation).toHaveAccessibleDescription(
			"A capa será removida do conteúdo, que passa a aparecer sem imagem no app. Esta ação não pode ser desfeita.",
		);
		await user.click(
			within(confirmation).getByRole("button", { name: "Cancelar" }),
		);

		await waitFor(() => expect(confirmation).not.toBeInTheDocument());
		expect(form).toBeInTheDocument();
		expect(requestsTo(fetchMock, REMOVE_COVER)).toHaveLength(0);
	});

	it("remove, confirma e volta ao estado sem capa", async () => {
		const { handlers, state, currentModule } = coverBackend(
			PUBLISHED_MODULE.cover,
		);
		const { fetchMock } = openWellbeingPage({
			...handlers,
			[REMOVE_COVER]: () => {
				state.cover = null;
				return jsonResponse(200, currentModule());
			},
		});
		const { user, form, coverSection, confirmation } = await openRemoveDialog();

		await user.click(
			within(confirmation).getByRole("button", { name: "Remover" }),
		);

		await waitFor(() => expect(confirmation).not.toBeInTheDocument());
		expect(await within(form).findByText("Capa removida.")).toBeInTheDocument();
		expect(
			await within(coverSection).findByText(/Sem capa: o card aparece/),
		).toBeInTheDocument();
		expect(requestsTo(fetchMock, REMOVE_COVER)).toHaveLength(1);
	});

	it("em erro, mantém a confirmação aberta com a mensagem do backend", async () => {
		const { handlers } = coverBackend(PUBLISHED_MODULE.cover);
		openWellbeingPage({
			...handlers,
			[REMOVE_COVER]: () =>
				errorResponse(500, "INTERNAL_ERROR", "Erro interno do servidor."),
		});
		const { user, confirmation } = await openRemoveDialog();

		await user.click(
			within(confirmation).getByRole("button", { name: "Remover" }),
		);

		expect(await within(confirmation).findByRole("alert")).toHaveTextContent(
			"Erro interno do servidor.",
		);
	});
});
