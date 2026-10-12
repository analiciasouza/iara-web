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

const UPLOADED_MEDIA: WellbeingMedia = {
	id: "8a6e0f1c-0000-4000-8000-0000000000e9",
	kind: "PDF",
	file: "http://api.test/media/wellbeing/2026/10/rotina.pdf",
	caption: "Rotina da noite",
	position: 0,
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

async function openEditDialog() {
	const user = userEvent.setup();
	await user.click(
		await screen.findByRole("button", { name: "Editar Higiene do sono" }),
	);
	const dialog = await screen.findByRole("dialog", { name: "Editar módulo" });
	return { user, dialog };
}

function attachmentList(dialog: HTMLElement) {
	return within(dialog).findByRole("list", { name: "Anexos" });
}

function fileInput(dialog: HTMLElement) {
	return within(dialog).getByLabelText("Adicionar anexo");
}

function kindSelect(dialog: HTMLElement) {
	return within(dialog).getByRole("combobox", { name: "Tipo" });
}

async function chooseKind(user: User, dialog: HTMLElement, kind: string) {
	await user.click(kindSelect(dialog));
	await user.click(await screen.findByRole("option", { name: kind }));
}

function sendButton(dialog: HTMLElement) {
	return within(dialog).getByRole("button", { name: "Enviar anexo" });
}

async function fillUploadForm(user: User, dialog: HTMLElement) {
	await chooseKind(user, dialog, "PDF");
	await user.type(
		within(dialog).getByLabelText("Legenda (opcional)"),
		"Rotina da noite",
	);
	await user.upload(fileInput(dialog), PDF_FILE);
}

describe("rota /wellbeing — anexos do módulo", () => {
	it("lista os anexos com o link da API, o tipo, a data de envio e a remoção", async () => {
		const { handlers } = moduleBackend([PDF_MEDIA, IMAGE_MEDIA, VIDEO_MEDIA]);
		openWellbeingPage(handlers);
		const { dialog } = await openEditDialog();

		const items = within(await attachmentList(dialog)).getAllByRole("listitem");
		expect(items).toHaveLength(3);

		const pdfLink = within(items[0]).getByRole("link", {
			name: "Guia do sono (abre em nova aba)",
		});
		// A URL é a que a API devolve em `file`, sem montar caminho.
		expect(pdfLink).toHaveAttribute("href", PDF_MEDIA.file);
		expect(pdfLink).toHaveAttribute("target", "_blank");
		expect(pdfLink).toHaveAttribute("rel", "noreferrer");
		expect(
			within(items[0]).getByText("PDF · Enviado em 05/03/2026"),
		).toBeInTheDocument();
		expect(
			within(items[0]).getByRole("button", {
				name: "Remover anexo Guia do sono",
			}),
		).toBeEnabled();

		// Sem legenda, o nome do anexo é o tipo.
		expect(
			within(items[1]).getByRole("link", {
				name: "Imagem (abre em nova aba)",
			}),
		).toHaveAttribute("href", IMAGE_MEDIA.file);
		expect(
			within(items[2]).getByText("Vídeo · Enviado em 07/03/2026"),
		).toBeInTheDocument();
		for (const item of items) {
			expect(item.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
		}
	});

	it("enquanto os anexos carregam, mostra skeleton sem esconder o envio", async () => {
		const pendingModule = deferredResponse();
		const { handlers } = moduleBackend([PDF_MEDIA]);
		openWellbeingPage({
			...handlers,
			[GET_MODULE]: () => pendingModule.promise,
		});
		const { dialog } = await openEditDialog();

		expect(within(dialog).getByText("Carregando anexos…")).toBeInTheDocument();
		expect(dialog.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(2);
		expect(within(dialog).queryByRole("list")).not.toBeInTheDocument();
		expect(fileInput(dialog)).toBeEnabled();

		pendingModule.resolve(
			jsonResponse(200, { ...PUBLISHED_MODULE, media: [PDF_MEDIA] }),
		);

		await attachmentList(dialog);
		expect(dialog.querySelector('[data-slot="skeleton"]')).toBeNull();
	});

	it("sem anexos, diz o que não existe e como enviar", async () => {
		const { handlers } = moduleBackend([]);
		openWellbeingPage(handlers);
		const { dialog } = await openEditDialog();

		expect(
			await within(dialog).findByText(
				"Nenhum anexo enviado ainda. Use a área acima para enviar o primeiro.",
			),
		).toBeInTheDocument();
		expect(within(dialog).queryByRole("list")).not.toBeInTheDocument();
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
		const { user, dialog } = await openEditDialog();

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(
			"Recurso não encontrado.",
		);

		await user.click(
			within(dialog).getByRole("button", { name: "Tentar novamente" }),
		);

		await attachmentList(dialog);
		expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
	});
});

describe("rota /wellbeing — enviar anexo", () => {
	it("pede o tipo e a legenda em campos próprios, sem deduzir do arquivo", async () => {
		const { handlers } = moduleBackend([]);
		openWellbeingPage(handlers);
		const { user, dialog } = await openEditDialog();

		expect(kindSelect(dialog)).toHaveTextContent("Selecione o tipo");
		expect(within(dialog).getByLabelText("Legenda (opcional)")).toHaveValue("");
		expect(fileInput(dialog)).toHaveAccessibleDescription(
			"Envie o documento arrastando para esta área ou selecionando no seu dispositivo.",
		);

		// Escolher um PDF não preenche o tipo.
		await user.upload(fileInput(dialog), PDF_FILE);
		expect(
			within(dialog).getByText("Arquivo selecionado: rotina.pdf"),
		).toBeInTheDocument();
		expect(kindSelect(dialog)).toHaveTextContent("Selecione o tipo");

		await user.click(kindSelect(dialog));
		const options = await screen.findAllByRole("option");
		expect(options.map((option) => option.textContent)).toEqual([
			"Imagem",
			"PDF",
			"Vídeo",
		]);
	});

	it("exige tipo e arquivo antes de chamar o backend", async () => {
		const { handlers } = moduleBackend([]);
		const { fetchMock } = openWellbeingPage(handlers);
		const { user, dialog } = await openEditDialog();

		await user.click(sendButton(dialog));

		const kindMessage = await within(dialog).findByText(
			"Selecione o tipo do anexo.",
		);
		expect(kindSelect(dialog)).toHaveAttribute("aria-invalid", "true");
		expect(kindSelect(dialog)).toHaveAttribute(
			"aria-describedby",
			kindMessage.id,
		);
		expect(within(dialog).getByText("Selecione um arquivo.")).toBeVisible();
		expect(fileInput(dialog)).toHaveAttribute("aria-invalid", "true");
		expect(fileInput(dialog)).toHaveAccessibleDescription(
			"Envie o documento arrastando para esta área ou selecionando no seu dispositivo. Selecione um arquivo.",
		);
		expect(requestsTo(fetchMock, UPLOAD)).toHaveLength(0);
	});

	it("limita a legenda ao tamanho que o backend aceita", async () => {
		const { handlers } = moduleBackend([]);
		const { fetchMock } = openWellbeingPage(handlers);
		const { user, dialog } = await openEditDialog();

		await chooseKind(user, dialog, "PDF");
		await user.upload(fileInput(dialog), PDF_FILE);
		await user.click(within(dialog).getByLabelText("Legenda (opcional)"));
		await user.paste("c".repeat(301));
		await user.click(sendButton(dialog));

		expect(
			await within(dialog).findByText(
				"A legenda deve ter no máximo 300 caracteres.",
			),
		).toBeVisible();
		expect(requestsTo(fetchMock, UPLOAD)).toHaveLength(0);
	});

	it("envia em multipart com progresso indeterminado, trava o diálogo e atualiza a lista", async () => {
		const pendingUpload = deferredResponse();
		const { handlers, media } = moduleBackend([]);
		const { fetchMock } = openWellbeingPage({
			...handlers,
			[UPLOAD]: () => pendingUpload.promise,
		});
		const { user, dialog } = await openEditDialog();

		await fillUploadForm(user, dialog);
		await user.click(sendButton(dialog));

		expect(
			await within(dialog).findByRole("button", { name: "Enviando…" }),
		).toBeDisabled();
		const progress = within(dialog).getByRole("progressbar", {
			name: "Enviando arquivo…",
		});
		expect(progress).not.toHaveAttribute("value");
		expect(fileInput(dialog)).toBeDisabled();
		// Nada está sendo salvo, mas o rodapé trava até o envio terminar.
		expect(
			within(dialog).getByRole("button", { name: "Salvar" }),
		).toBeDisabled();
		expect(
			within(dialog).getByRole("button", { name: "Cancelar" }),
		).toBeDisabled();
		// Esc não fecha no meio do envio: o resultado ficaria sem ser visto.
		await user.keyboard("{Escape}");
		expect(dialog).toBeInTheDocument();

		media.push(UPLOADED_MEDIA);
		pendingUpload.resolve(jsonResponse(201, UPLOADED_MEDIA));

		expect(
			await within(dialog).findByText("Anexo rotina.pdf enviado."),
		).toBeInTheDocument();
		const list = await attachmentList(dialog);
		expect(
			within(list).getByRole("link", {
				name: "Rotina da noite (abre em nova aba)",
			}),
		).toHaveAttribute("href", UPLOADED_MEDIA.file);

		const [request] = requestsTo(fetchMock, UPLOAD);
		const body = request.body as FormData;
		// `position` da mídia não é enviado.
		expect([...body.keys()]).toEqual(["kind", "file", "caption"]);
		expect(body.get("kind")).toBe("PDF");
		expect(body.get("caption")).toBe("Rotina da noite");
		expect(body.get("file")).toBe(PDF_FILE);
		expect(request.headers.has("Content-Type")).toBe(false);

		// O formulário volta ao início para o próximo anexo.
		expect(kindSelect(dialog)).toHaveTextContent("Selecione o tipo");
		expect(within(dialog).getByLabelText("Legenda (opcional)")).toHaveValue("");
		expect(
			within(dialog).queryByText(/Arquivo selecionado/),
		).not.toBeInTheDocument();
		expect(within(dialog).queryByRole("progressbar")).not.toBeInTheDocument();
		expect(
			within(dialog).getByRole("button", { name: "Salvar" }),
		).toBeEnabled();
	});

	it("aceita o arquivo solto na área de envio", async () => {
		const { handlers, media } = moduleBackend([]);
		const { fetchMock } = openWellbeingPage({
			...handlers,
			[UPLOAD]: () => {
				media.push({ ...UPLOADED_MEDIA, kind: "IMAGE", caption: "" });
				return jsonResponse(201, UPLOADED_MEDIA);
			},
		});
		const { user, dialog } = await openEditDialog();

		await chooseKind(user, dialog, "Imagem");
		fireEvent.drop(fileInput(dialog), { dataTransfer: { files: [PDF_FILE] } });
		expect(
			await within(dialog).findByText("Arquivo selecionado: rotina.pdf"),
		).toBeInTheDocument();
		await user.click(sendButton(dialog));

		await within(dialog).findByText("Anexo rotina.pdf enviado.");
		const body = requestsTo(fetchMock, UPLOAD)[0].body as FormData;
		// O tipo enviado é o escolhido no select, mesmo com um PDF.
		expect(body.get("kind")).toBe("IMAGE");
		expect([...body.keys()]).toEqual(["kind", "file"]);
	});

	it("leva o erro de details do backend para o campo do arquivo", async () => {
		const { handlers } = moduleBackend([]);
		openWellbeingPage({
			...handlers,
			[UPLOAD]: () =>
				errorResponse(400, "VALIDATION", "Dados inválidos.", {
					file: ["O arquivo enviado está vazio."],
				}),
		});
		const { user, dialog } = await openEditDialog();

		await fillUploadForm(user, dialog);
		await user.click(sendButton(dialog));

		expect(
			await within(dialog).findByText("O arquivo enviado está vazio."),
		).toBeVisible();
		expect(fileInput(dialog)).toHaveAttribute("aria-invalid", "true");
		expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
		expect(sendButton(dialog)).toBeEnabled();
		// O que foi preenchido continua lá para nova tentativa.
		expect(
			within(dialog).getByText("Arquivo selecionado: rotina.pdf"),
		).toBeInTheDocument();
	});

	it("erro que não é de campo vira alerta no formulário de envio", async () => {
		const { handlers } = moduleBackend([]);
		openWellbeingPage({
			...handlers,
			[UPLOAD]: () =>
				errorResponse(500, "INTERNAL_ERROR", "Erro interno do servidor."),
		});
		const { user, dialog } = await openEditDialog();

		await fillUploadForm(user, dialog);
		await user.click(sendButton(dialog));

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(
			"Erro interno do servidor.",
		);
		expect(within(dialog).queryByRole("status")).toBeEmptyDOMElement();
	});
});

async function openRemoveDialog(user: User, dialog: HTMLElement) {
	await user.click(
		await within(dialog).findByRole("button", {
			name: "Remover anexo Guia do sono",
		}),
	);
	return screen.findByRole("alertdialog", { name: "Remover anexo" });
}

describe("rota /wellbeing — remover anexo", () => {
	it("pede confirmação com o nome do anexo e mantém o módulo aberto ao cancelar", async () => {
		const { handlers } = moduleBackend([PDF_MEDIA]);
		const { fetchMock } = openWellbeingPage(handlers);
		const { user, dialog } = await openEditDialog();

		const confirmation = await openRemoveDialog(user, dialog);

		expect(confirmation).toHaveAccessibleDescription(
			'O anexo "Guia do sono" será removido do módulo. Esta ação não pode ser desfeita.',
		);

		await user.click(
			within(confirmation).getByRole("button", { name: "Cancelar" }),
		);

		await waitFor(() => expect(confirmation).not.toBeInTheDocument());
		expect(dialog).toBeInTheDocument();
		expect(requestsTo(fetchMock, DELETE_PDF)).toHaveLength(0);
	});

	it("Esc fecha só a confirmação, não o diálogo do módulo", async () => {
		const { handlers } = moduleBackend([PDF_MEDIA]);
		openWellbeingPage(handlers);
		const { user, dialog } = await openEditDialog();
		const confirmation = await openRemoveDialog(user, dialog);

		await user.keyboard("{Escape}");

		await waitFor(() => expect(confirmation).not.toBeInTheDocument());
		expect(dialog).toBeInTheDocument();
	});

	it("remove, trava o botão durante o envio e atualiza a lista de anexos", async () => {
		const pendingDelete = deferredResponse();
		const { handlers, media } = moduleBackend([PDF_MEDIA]);
		const { fetchMock } = openWellbeingPage({
			...handlers,
			[DELETE_PDF]: () => pendingDelete.promise,
		});
		const { user, dialog } = await openEditDialog();
		const confirmation = await openRemoveDialog(user, dialog);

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
		expect(dialog).toBeInTheDocument();
		expect(
			await within(dialog).findByText("Anexo Guia do sono removido."),
		).toBeInTheDocument();
		expect(
			await within(dialog).findByText(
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
		const { user, dialog } = await openEditDialog();
		const confirmation = await openRemoveDialog(user, dialog);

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
		const { user, dialog } = await openEditDialog();
		await fillUploadForm(user, dialog);
		await user.click(sendButton(dialog));
		await within(dialog).findByText("Anexo rotina.pdf enviado.");

		await openRemoveDialog(user, dialog);

		expect(
			screen.queryByText("Anexo rotina.pdf enviado."),
		).not.toBeInTheDocument();
	});
});
