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
	categoriesList,
	coverRoute,
	MODULES_ROUTE,
	moduleRoute,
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
	"Arraste uma imagem para esta área ou selecione no seu dispositivo. JPEG, PNG ou WebP de até 5 MB, de preferência na horizontal (16:9).";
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
	it("sem capa, diz o efeito no app e oferece o envio com os limites", async () => {
		const { handlers } = coverBackend(null);
		openWellbeingPage(handlers);
		const { coverSection } = await openEditForm();

		expect(
			await within(coverSection).findByText(
				"Nenhuma capa enviada. Sem capa, o card do conteúdo aparece sem imagem no app.",
			),
		).toBeInTheDocument();
		const input = within(coverSection).getByLabelText("Adicionar capa");
		expect(input).toHaveAccessibleDescription(COVER_HINT);
		expect(input).toHaveAttribute("accept", "image/jpeg,image/png,image/webp");
		expect(input).not.toHaveAttribute("multiple");
		expect(
			within(coverSection).queryByRole("button", { name: "Remover capa" }),
		).not.toBeInTheDocument();
	});

	it("com capa, mostra a prévia com a URL da API, a troca e a remoção", async () => {
		const { handlers } = coverBackend(PUBLISHED_MODULE.cover);
		openWellbeingPage(handlers);
		const { coverSection } = await openEditForm();

		const preview = await within(coverSection).findByRole("img", {
			name: "Capa atual do conteúdo",
		});
		expect(preview).toHaveAttribute("src", PUBLISHED_MODULE.cover);
		expect(within(coverSection).getByLabelText("Trocar capa")).toBeEnabled();
		expect(
			within(coverSection).getByRole("button", { name: "Remover capa" }),
		).toBeEnabled();
	});

	it("enquanto o módulo carrega, mostra o skeleton da capa", async () => {
		const pendingModule = deferredResponse();
		const { handlers, currentModule } = coverBackend(null);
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

		pendingModule.resolve(jsonResponse(200, currentModule()));

		await within(coverSection).findByText(/Nenhuma capa enviada/);
		expect(coverSection.querySelector('[data-slot="skeleton"]')).toBeNull();
	});

	it("envia a capa em multipart, trava o rodapé durante o envio e mostra a prévia nova", async () => {
		const pendingUpload = deferredResponse();
		const { handlers, state, currentModule } = coverBackend(null);
		const { fetchMock } = openWellbeingPage({
			...handlers,
			[SET_COVER]: () => pendingUpload.promise,
		});
		const { user, form, coverSection } = await openEditForm();
		await within(coverSection).findByText(/Nenhuma capa enviada/);

		await user.upload(
			within(coverSection).getByLabelText("Adicionar capa"),
			COVER_FILE,
		);

		expect(
			await within(coverSection).findByRole("progressbar", {
				name: "Enviando capa…",
			}),
		).toBeInTheDocument();
		expect(within(form).getByRole("button", { name: "Salvar" })).toBeDisabled();

		state.cover = COVER_URL;
		pendingUpload.resolve(jsonResponse(200, currentModule()));

		expect(await within(form).findByText("Capa enviada.")).toBeInTheDocument();
		expect(
			await within(coverSection).findByRole("img", {
				name: "Capa atual do conteúdo",
			}),
		).toHaveAttribute("src", COVER_URL);
		expect(within(form).getByRole("button", { name: "Salvar" })).toBeEnabled();

		const [request] = requestsTo(fetchMock, SET_COVER);
		const body = request.body as FormData;
		expect([...body.keys()]).toEqual(["cover"]);
		expect(body.get("cover")).toBe(COVER_FILE);
	});

	it("enviar com capa já salva confirma a substituição", async () => {
		const { handlers, state, currentModule } = coverBackend(
			PUBLISHED_MODULE.cover,
		);
		openWellbeingPage({
			...handlers,
			[SET_COVER]: () => {
				state.cover = COVER_URL;
				return jsonResponse(200, currentModule());
			},
		});
		const { form, coverSection } = await openEditForm();

		dropFile(
			await within(coverSection).findByLabelText("Trocar capa"),
			COVER_FILE,
		);

		expect(
			await within(form).findByText("Capa substituída."),
		).toBeInTheDocument();
	});

	it.each([
		[
			new File(["gif"], "anim.gif", { type: "image/gif" }),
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
	])("recusa %o sem chamar a API", async (file, message) => {
		const { handlers } = coverBackend(null);
		const { fetchMock } = openWellbeingPage({
			...handlers,
			[SET_COVER]: () => jsonResponse(200, PUBLISHED_MODULE),
		});
		const { coverSection } = await openEditForm();
		const input = await within(coverSection).findByLabelText("Adicionar capa");

		dropFile(input, file);

		const alert = await within(coverSection).findByRole("alert");
		expect(alert).toHaveTextContent(message);
		expect(input).toHaveAttribute("aria-invalid", "true");
		expect(input).toHaveAccessibleDescription(`${COVER_HINT} ${message}`);
		expect(requestsTo(fetchMock, SET_COVER)).toHaveLength(0);
	});

	it("mostra a recusa do backend junto da área de envio", async () => {
		const { handlers } = coverBackend(null);
		openWellbeingPage({
			...handlers,
			[SET_COVER]: () =>
				errorResponse(400, "VALIDATION", "Dados inválidos.", {
					cover: ["A capa deve ter no máximo 5 MB."],
				}),
		});
		const { coverSection } = await openEditForm();

		dropFile(
			await within(coverSection).findByLabelText("Adicionar capa"),
			COVER_FILE,
		);

		expect(await within(coverSection).findByRole("alert")).toHaveTextContent(
			"A capa deve ter no máximo 5 MB.",
		);
		expect(within(coverSection).getByLabelText("Adicionar capa")).toBeEnabled();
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
			await within(coverSection).findByText(/Nenhuma capa enviada/),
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
