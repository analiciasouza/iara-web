import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { WellbeingMedia } from "#/api/wellbeing";
import {
	deferredResponse,
	errorResponse,
	jsonResponse,
	requestsTo,
} from "#/test/http";
import { pageOf } from "#/test/teacher-fixtures";
import {
	categoriesList,
	deleteMediaRoute,
	IMAGE_MEDIA,
	MODULES_ROUTE,
	moduleRoute,
	openWellbeingPage,
	PDF_MEDIA,
	PUBLISHED_MODULE,
	uploadMediaRoute,
	VIDEO_MEDIA,
} from "#/test/wellbeing-fixtures";

vi.mock("@tanstack/react-devtools", () => ({ TanStackDevtools: () => null }));

const MODULE_ID = PUBLISHED_MODULE.id;
const GET_MODULE = moduleRoute("GET", MODULE_ID);
const UPLOAD = uploadMediaRoute(MODULE_ID);
const DELETE_PDF = deleteMediaRoute(MODULE_ID, PDF_MEDIA.id);

const PDF_FILE = new File(["%PDF"], "rotina.pdf", { type: "application/pdf" });
const UNSUPPORTED_MESSAGE =
	"Tipo de arquivo não suportado. Envie imagem, PDF ou vídeo.";

const UPLOADED_MEDIA: WellbeingMedia = {
	id: "8a6e0f1c-0000-4000-8000-0000000000e9",
	kind: "PDF",
	file: "http://api.test/media/wellbeing/2026/10/rotina.pdf",
	caption: "",
	position: 0,
	size_bytes: 4,
	page_count: null,
	created_at: "2026-10-11T12:00:00Z",
	updated_at: "2026-10-11T12:00:00Z",
};

/** Backend em memória: a mídia enviada ou removida reflete na listagem e no detalhe. */
function moduleBackend(initialMedia: WellbeingMedia[]) {
	const media = [...initialMedia];
	const currentModule = () => ({ ...PUBLISHED_MODULE, media });
	return {
		media,
		handlers: {
			...categoriesList,
			[MODULES_ROUTE]: () => jsonResponse(200, pageOf([currentModule()])),
			[GET_MODULE]: () => jsonResponse(200, currentModule()),
		},
	};
}

type User = ReturnType<typeof userEvent.setup>;

async function openEditForm() {
	const user = userEvent.setup();
	await user.click(
		await screen.findByRole("button", { name: "Editar Higiene do sono" }),
	);
	const form = await screen.findByRole("region", { name: "Editar conteúdo" });
	return { user, form };
}

function attachmentList(form: HTMLElement) {
	return within(form).findByRole("list", { name: "Anexos enviados" });
}

function fileInput(form: HTMLElement) {
	return within(form).getByLabelText("Adicionar anexo/imagem");
}

/** Solta o arquivo na área: o seletor do dispositivo filtraria pelo `accept`. */
function dropFile(form: HTMLElement, file: File) {
	fireEvent.drop(fileInput(form), { dataTransfer: { files: [file] } });
}

describe("rota /wellbeing — anexos do conteúdo", () => {
	it("lista os anexos com o ícone do tipo, o nome do arquivo como link, a data de envio e a remoção", async () => {
		const { handlers } = moduleBackend([PDF_MEDIA, IMAGE_MEDIA, VIDEO_MEDIA]);
		openWellbeingPage(handlers);
		const { form } = await openEditForm();

		const items = within(await attachmentList(form)).getAllByRole("listitem");
		expect(items).toHaveLength(3);

		// O nome é o do arquivo, mesmo com legenda cadastrada; a API não tem campo de nome.
		const pdfLink = within(items[0]).getByRole("link", {
			name: "guia-do-sono.pdf (abre em nova aba)",
		});
		// A URL é a que a API devolve em `file`, sem montar caminho.
		expect(pdfLink).toHaveAttribute("href", PDF_MEDIA.file);
		expect(pdfLink).toHaveAttribute("target", "_blank");
		expect(pdfLink).toHaveAttribute("rel", "noreferrer");
		expect(within(items[0]).getByText("Enviado dia 05/03/2026")).toBeVisible();
		expect(
			within(items[0]).getByRole("button", {
				name: "Remover anexo guia-do-sono.pdf",
			}),
		).toBeEnabled();

		expect(
			within(items[1]).getByRole("link", {
				name: "quarto.png (abre em nova aba)",
			}),
		).toHaveAttribute("href", IMAGE_MEDIA.file);
		expect(within(items[2]).getByText("Enviado dia 07/03/2026")).toBeVisible();

		// Ícones de tipo são decorativos: imagem do design para PDF e imagem...
		const pdfIcon = items[0].querySelector("img");
		const imageIcon = items[1].querySelector("img");
		expect(pdfIcon).toHaveAttribute("alt", "");
		expect(pdfIcon?.getAttribute("src")).toContain("file-pdf");
		expect(imageIcon).toHaveAttribute("alt", "");
		expect(imageIcon?.getAttribute("src")).toContain("file-image");
		// ...e ícone de traço para vídeo, que o design não desenhou.
		expect(items[2].querySelector("img")).toBeNull();
		expect(items[2].querySelector("svg")).toHaveAttribute(
			"aria-hidden",
			"true",
		);
	});

	it("enquanto os anexos carregam, mostra skeleton sem esconder o envio", async () => {
		const pendingModule = deferredResponse();
		const { handlers } = moduleBackend([PDF_MEDIA]);
		openWellbeingPage({
			...handlers,
			[GET_MODULE]: () => pendingModule.promise,
		});
		const { form } = await openEditForm();

		expect(within(form).getByText("Carregando anexos…")).toBeInTheDocument();
		expect(form.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(2);
		expect(within(form).queryByRole("list")).not.toBeInTheDocument();
		expect(fileInput(form)).toBeEnabled();

		pendingModule.resolve(
			jsonResponse(200, { ...PUBLISHED_MODULE, media: [PDF_MEDIA] }),
		);

		await attachmentList(form);
		expect(form.querySelector('[data-slot="skeleton"]')).toBeNull();
	});

	it("sem anexos, diz o que não existe e como enviar", async () => {
		const { handlers } = moduleBackend([]);
		openWellbeingPage(handlers);
		const { form } = await openEditForm();

		expect(
			await within(form).findByText(
				"Nenhum anexo enviado ainda. Use a área acima para enviar o primeiro.",
			),
		).toBeInTheDocument();
		expect(within(form).queryByRole("list")).not.toBeInTheDocument();
	});

	it("em erro ao carregar os anexos, permite tentar novamente", async () => {
		let attempts = 0;
		const { handlers } = moduleBackend([PDF_MEDIA]);
		openWellbeingPage({
			...handlers,
			[GET_MODULE]: () => {
				attempts += 1;
				return attempts === 1
					? errorResponse(404, "NOT_FOUND", "Recurso não encontrado.")
					: jsonResponse(200, { ...PUBLISHED_MODULE, media: [PDF_MEDIA] });
			},
		});
		const { user, form } = await openEditForm();

		expect(await within(form).findByRole("alert")).toHaveTextContent(
			"Recurso não encontrado.",
		);

		await user.click(
			within(form).getByRole("button", { name: "Tentar novamente" }),
		);

		await attachmentList(form);
		expect(within(form).queryByRole("alert")).not.toBeInTheDocument();
	});
});

describe("rota /wellbeing — enviar anexo", () => {
	it("a área de envio não tem campo de tipo, de legenda nem botão de enviar", async () => {
		const { handlers } = moduleBackend([]);
		openWellbeingPage(handlers);
		const { form } = await openEditForm();

		expect(fileInput(form)).toHaveAccessibleDescription(
			"Envie o documento arrastando para esta área ou selecionando no seu dispositivo.",
		);
		expect(fileInput(form)).toHaveAttribute(
			"accept",
			"image/*,application/pdf,video/*",
		);
		expect(
			within(form).queryByRole("combobox", { name: "Tipo" }),
		).not.toBeInTheDocument();
		expect(within(form).queryByLabelText(/Legenda/)).not.toBeInTheDocument();
		expect(
			within(form).queryByRole("button", { name: "Enviar anexo" }),
		).not.toBeInTheDocument();
		expect(within(form).queryByText(/500 MB/)).not.toBeInTheDocument();
	});

	it("escolher o arquivo já envia, em multipart, com progresso indeterminado, e atualiza a lista", async () => {
		const pendingUpload = deferredResponse();
		const { handlers, media } = moduleBackend([]);
		const { fetchMock } = openWellbeingPage({
			...handlers,
			[UPLOAD]: () => pendingUpload.promise,
		});
		const { user, form } = await openEditForm();

		await user.upload(fileInput(form), PDF_FILE);

		const progress = await within(form).findByRole("progressbar", {
			name: "Enviando arquivo…",
		});
		expect(progress).not.toHaveAttribute("value");
		// Anunciado a leitor de tela pela região de status da área de envio.
		expect(within(form).getByText("Enviando arquivo…")).toBeInTheDocument();
		expect(fileInput(form)).toBeDisabled();
		// Nada está sendo salvo, mas o rodapé trava até o envio terminar.
		expect(within(form).getByRole("button", { name: "Salvar" })).toBeDisabled();
		expect(
			within(form).getByRole("button", { name: "Cancelar" }),
		).toBeDisabled();

		media.push(UPLOADED_MEDIA);
		pendingUpload.resolve(jsonResponse(201, UPLOADED_MEDIA));

		expect(
			await within(form).findByText("Anexo rotina.pdf enviado."),
		).toBeInTheDocument();
		const list = await attachmentList(form);
		expect(
			within(list).getByRole("link", { name: "rotina.pdf (abre em nova aba)" }),
		).toHaveAttribute("href", UPLOADED_MEDIA.file);

		const [request] = requestsTo(fetchMock, UPLOAD);
		const body = request.body as FormData;
		// O tipo vem do MIME do arquivo; `caption` e `position` não são enviados.
		expect([...body.keys()]).toEqual(["kind", "file"]);
		expect(body.get("kind")).toBe("PDF");
		expect(body.get("file")).toBe(PDF_FILE);
		expect(request.headers.has("Content-Type")).toBe(false);

		expect(within(form).queryByRole("progressbar")).not.toBeInTheDocument();
		expect(fileInput(form)).toBeEnabled();
		expect(within(form).getByRole("button", { name: "Salvar" })).toBeEnabled();
	});

	it.each([
		["image/png", "IMAGE"],
		["video/mp4", "VIDEO"],
	])("deduz %s como %s no arquivo solto na área", async (type, kind) => {
		const file = new File(["conteúdo"], "pausa", { type });
		const { handlers } = moduleBackend([]);
		const { fetchMock } = openWellbeingPage({
			...handlers,
			[UPLOAD]: () => jsonResponse(201, UPLOADED_MEDIA),
		});
		const { form } = await openEditForm();

		dropFile(form, file);

		await within(form).findByText("Anexo pausa enviado.");
		const body = requestsTo(fetchMock, UPLOAD)[0].body as FormData;
		expect(body.get("kind")).toBe(kind);
		expect(body.get("file")).toBe(file);
	});

	it("recusa tipo não suportado sem chamar a API e limpa o erro no próximo envio", async () => {
		const { handlers } = moduleBackend([]);
		const { fetchMock } = openWellbeingPage({
			...handlers,
			[UPLOAD]: () => jsonResponse(201, UPLOADED_MEDIA),
		});
		const { form } = await openEditForm();

		dropFile(form, new File(["oi"], "notas.txt", { type: "text/plain" }));

		const alert = await within(form).findByRole("alert");
		expect(alert).toHaveTextContent(UNSUPPORTED_MESSAGE);
		expect(fileInput(form)).toHaveAttribute("aria-invalid", "true");
		expect(fileInput(form)).toHaveAccessibleDescription(
			`Envie o documento arrastando para esta área ou selecionando no seu dispositivo. ${UNSUPPORTED_MESSAGE}`,
		);
		expect(requestsTo(fetchMock, UPLOAD)).toHaveLength(0);

		dropFile(form, PDF_FILE);

		await within(form).findByText("Anexo rotina.pdf enviado.");
		expect(within(form).queryByRole("alert")).not.toBeInTheDocument();
		expect(fileInput(form)).toHaveAttribute("aria-invalid", "false");
		expect(requestsTo(fetchMock, UPLOAD)).toHaveLength(1);
	});

	it("mostra o erro de details do backend junto da área de envio", async () => {
		const { handlers } = moduleBackend([]);
		openWellbeingPage({
			...handlers,
			[UPLOAD]: () =>
				errorResponse(400, "VALIDATION", "Dados inválidos.", {
					file: ["O arquivo enviado está vazio."],
				}),
		});
		const { user, form } = await openEditForm();

		await user.upload(fileInput(form), PDF_FILE);

		const alert = await within(form).findByRole("alert");
		expect(alert).toHaveTextContent("O arquivo enviado está vazio.");
		expect(fileInput(form)).toHaveAttribute("aria-invalid", "true");
		expect(fileInput(form).getAttribute("aria-describedby")).toContain(
			alert.id,
		);
		expect(fileInput(form)).toBeEnabled();
		expect(
			within(form).queryByText("Anexo rotina.pdf enviado."),
		).not.toBeInTheDocument();
	});

	it("erro que não é de validação também aparece junto da área de envio", async () => {
		const { handlers } = moduleBackend([]);
		openWellbeingPage({
			...handlers,
			[UPLOAD]: () =>
				errorResponse(500, "INTERNAL_ERROR", "Erro interno do servidor."),
		});
		const { user, form } = await openEditForm();

		await user.upload(fileInput(form), PDF_FILE);

		expect(await within(form).findByRole("alert")).toHaveTextContent(
			"Erro interno do servidor.",
		);
	});
});

async function openRemoveDialog(user: User, form: HTMLElement) {
	await user.click(
		await within(form).findByRole("button", {
			name: "Remover anexo guia-do-sono.pdf",
		}),
	);
	return screen.findByRole("alertdialog", { name: "Remover anexo" });
}

describe("rota /wellbeing — remover anexo", () => {
	it("pede confirmação com o nome do arquivo e mantém o formulário aberto ao cancelar", async () => {
		const { handlers } = moduleBackend([PDF_MEDIA]);
		const { fetchMock } = openWellbeingPage(handlers);
		const { user, form } = await openEditForm();

		const confirmation = await openRemoveDialog(user, form);

		expect(confirmation).toHaveAccessibleDescription(
			'O anexo "guia-do-sono.pdf" será removido do conteúdo. Esta ação não pode ser desfeita.',
		);

		await user.click(
			within(confirmation).getByRole("button", { name: "Cancelar" }),
		);

		await waitFor(() => expect(confirmation).not.toBeInTheDocument());
		expect(form).toBeInTheDocument();
		expect(requestsTo(fetchMock, DELETE_PDF)).toHaveLength(0);
	});

	it("Esc fecha só a confirmação, não o formulário", async () => {
		const { handlers } = moduleBackend([PDF_MEDIA]);
		openWellbeingPage(handlers);
		const { user, form } = await openEditForm();
		const confirmation = await openRemoveDialog(user, form);

		await user.keyboard("{Escape}");

		await waitFor(() => expect(confirmation).not.toBeInTheDocument());
		expect(form).toBeInTheDocument();
	});

	it("remove, trava o botão durante o envio e atualiza a lista de anexos", async () => {
		const pendingDelete = deferredResponse();
		const { handlers, media } = moduleBackend([PDF_MEDIA]);
		const { fetchMock } = openWellbeingPage({
			...handlers,
			[DELETE_PDF]: () => pendingDelete.promise,
		});
		const { user, form } = await openEditForm();
		const confirmation = await openRemoveDialog(user, form);

		await user.click(
			within(confirmation).getByRole("button", { name: "Remover" }),
		);

		expect(
			await within(confirmation).findByRole("button", { name: "Removendo…" }),
		).toBeDisabled();

		media.length = 0;
		pendingDelete.resolve(new Response(null, { status: 204 }));

		await waitFor(() => expect(confirmation).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, DELETE_PDF)).toHaveLength(1);
		expect(form).toBeInTheDocument();
		expect(
			await within(form).findByText("Anexo guia-do-sono.pdf removido."),
		).toBeInTheDocument();
		expect(
			await within(form).findByText(
				"Nenhum anexo enviado ainda. Use a área acima para enviar o primeiro.",
			),
		).toBeInTheDocument();
	});

	it("em erro, mantém a confirmação aberta com a mensagem do backend", async () => {
		const { handlers } = moduleBackend([PDF_MEDIA]);
		openWellbeingPage({
			...handlers,
			[DELETE_PDF]: () =>
				errorResponse(404, "NOT_FOUND", "Mídia não encontrada."),
		});
		const { user, form } = await openEditForm();
		const confirmation = await openRemoveDialog(user, form);

		await user.click(
			within(confirmation).getByRole("button", { name: "Remover" }),
		);

		expect(await within(confirmation).findByRole("alert")).toHaveTextContent(
			"Mídia não encontrada.",
		);
		expect(
			within(confirmation).getByRole("button", { name: "Remover" }),
		).toBeEnabled();
	});

	it("a confirmação de um envio some ao abrir a remoção", async () => {
		const { handlers, media } = moduleBackend([PDF_MEDIA]);
		openWellbeingPage({
			...handlers,
			[UPLOAD]: () => {
				media.push(UPLOADED_MEDIA);
				return jsonResponse(201, UPLOADED_MEDIA);
			},
		});
		const { user, form } = await openEditForm();
		await user.upload(fileInput(form), PDF_FILE);
		await within(form).findByText("Anexo rotina.pdf enviado.");

		await openRemoveDialog(user, form);

		expect(
			screen.queryByText("Anexo rotina.pdf enviado."),
		).not.toBeInTheDocument();
	});
});
