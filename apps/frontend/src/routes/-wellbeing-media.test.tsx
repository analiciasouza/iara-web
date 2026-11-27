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
	CREATE_MODULE_ROUTE,
	CREATED_MODULE,
	categoriesList,
	chooseMaterial,
	clickSave,
	deleteMediaRoute,
	IMAGE_MEDIA,
	MODULES_ROUTE,
	moduleRoute,
	openFilledCreateForm,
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
const IMAGE_FILE = new File(["png"], "quarto.png", { type: "image/png" });
const VIDEO_FILE = new File(["mp4"], "alongamento.mp4", { type: "video/mp4" });
const UPDATE = moduleRoute("PATCH", MODULE_ID);
const UPLOAD_CREATED = uploadMediaRoute(CREATED_MODULE.id);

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
			[UPDATE]: () => jsonResponse(200, currentModule()),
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

/** Arquivo com o tamanho informado, sem alocar o conteúdo inteiro. */
function fileOfSize(name: string, type: string, size: number) {
	const file = new File(["x"], name, { type });
	Object.defineProperty(file, "size", { value: size });
	return file;
}

const PICKER_LABELS = {
	PDF: "Adicionar PDF",
	Imagem: "Adicionar imagem",
	Vídeo: "Adicionar vídeo",
} as const;

type MaterialOption = keyof typeof PICKER_LABELS;

/** Escolhe o tipo em "Tipo de material" e devolve a área de envio dele. */
async function openPicker(user: User, form: HTMLElement, type: MaterialOption) {
	await chooseMaterial(user, form, type);
	return within(form).getByLabelText(PICKER_LABELS[type]);
}

/** Solta os arquivos na área: o seletor do dispositivo filtraria pelo `accept`. */
function dropFiles(input: HTMLElement, files: File[]) {
	fireEvent.drop(input, { dataTransfer: { files } });
}

function pendingList(form: HTMLElement) {
	return within(form).getByRole("list", { name: "Anexos a enviar" });
}

describe("rota /wellbeing — anexos do conteúdo", () => {
	it("lista os anexos com miniatura ou ícone, o nome do arquivo como link, data, tamanho, páginas e a remoção", async () => {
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
		expect(
			within(items[0]).getByText("Enviado dia 05/03/2026 · 2,4 MB · 8 páginas"),
		).toBeVisible();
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
		expect(
			within(items[1]).getByText("Enviado dia 06/03/2026 · 340 KB"),
		).toBeVisible();
		expect(
			within(items[2]).getByText("Enviado dia 07/03/2026 · 15 MB"),
		).toBeVisible();

		// Miniaturas são decorativas: ícone do design para PDF, o próprio arquivo para imagem...
		const pdfIcon = items[0].querySelector("img");
		const imagePreview = items[1].querySelector("img");
		expect(pdfIcon).toHaveAttribute("alt", "");
		expect(pdfIcon?.getAttribute("src")).toContain("file-pdf");
		expect(imagePreview).toHaveAttribute("alt", "");
		expect(imagePreview).toHaveAttribute("src", IMAGE_MEDIA.file);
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
		const attachments = within(form).getByRole("region", { name: "Anexos" });
		expect(attachments.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(
			2,
		);
		expect(within(form).queryByRole("list")).not.toBeInTheDocument();
		// Escolher arquivo não depende da lista carregada.
		expect(
			within(form).getByRole("combobox", { name: "Tipo de material" }),
		).toBeEnabled();

		pendingModule.resolve(
			jsonResponse(200, { ...PUBLISHED_MODULE, media: [PDF_MEDIA] }),
		);

		await attachmentList(form);
		expect(form.querySelector('[data-slot="skeleton"]')).toBeNull();
	});

	it("sem anexos, diz que ainda não há nenhum", async () => {
		const { handlers } = moduleBackend([]);
		openWellbeingPage(handlers);
		const { form } = await openEditForm();

		expect(
			await within(form).findByText("Nenhum anexo enviado ainda."),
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

describe("rota /wellbeing — escolher anexos", () => {
	it("o tipo de material oferece Link, PDF, Imagem e Vídeo", async () => {
		const { handlers } = moduleBackend([]);
		openWellbeingPage(handlers);
		const { user, form } = await openEditForm();

		await user.click(
			within(form).getByRole("combobox", { name: "Tipo de material" }),
		);
		expect(
			(await screen.findAllByRole("option")).map(
				(option) => option.textContent,
			),
		).toEqual(["Trocar link", "PDF", "Imagem", "Vídeo"]);
	});

	it.each([
		[
			"PDF",
			"application/pdf",
			"Arraste ou clique para escolher um ou mais PDFs, até 50 MB cada. Eles são enviados ao salvar.",
		],
		[
			"Imagem",
			"image/*",
			"Arraste ou clique para escolher um ou mais imagens, até 10 MB cada. Eles são enviados ao salvar.",
		],
		[
			"Vídeo",
			"video/*",
			"Arraste ou clique para escolher um ou mais vídeos, até 500 MB cada. Eles são enviados ao salvar.",
		],
	] as const)(
		"o tipo %s mostra a área de envio só daquele tipo, com o limite",
		async (type, accept, hint) => {
			const { handlers } = moduleBackend([]);
			openWellbeingPage(handlers);
			const { user, form } = await openEditForm();

			const input = await openPicker(user, form, type);

			expect(input).toHaveAttribute("accept", accept);
			expect(input).toHaveAttribute("multiple");
			expect(input).toHaveAccessibleDescription(hint);
			// Os campos do link só aparecem com o tipo "Link".
			expect(
				within(form).queryByLabelText("Link (URL)"),
			).not.toBeInTheDocument();
		},
	);

	it("escolher não envia: o arquivo entra na lista a enviar e pode ser descartado", async () => {
		const { handlers } = moduleBackend([]);
		const { fetchMock } = openWellbeingPage(handlers);
		const { user, form } = await openEditForm();
		await within(form).findByText("Nenhum anexo enviado ainda.");

		await user.upload(await openPicker(user, form, "PDF"), PDF_FILE);

		const [item] = within(pendingList(form)).getAllByRole("listitem");
		expect(within(item).getByText("rotina.pdf")).toBeVisible();
		expect(within(item).getByText("4 B · Enviado ao salvar")).toBeVisible();
		expect(item.querySelector("img")?.getAttribute("src")).toContain(
			"file-pdf",
		);
		expect(
			within(form).queryByText("Nenhum anexo enviado ainda."),
		).not.toBeInTheDocument();
		expect(requestsTo(fetchMock, UPLOAD)).toHaveLength(0);

		await user.click(
			within(item).getByRole("button", { name: "Descartar rotina.pdf" }),
		);

		expect(
			within(form).queryByRole("list", { name: "Anexos a enviar" }),
		).not.toBeInTheDocument();
		expect(
			within(form).getByText("Nenhum anexo enviado ainda."),
		).toBeInTheDocument();
	});

	it("arquivos de tipos diferentes se juntam na mesma lista, com o ícone de cada tipo", async () => {
		const { handlers } = moduleBackend([]);
		openWellbeingPage(handlers);
		const { user, form } = await openEditForm();

		await user.upload(await openPicker(user, form, "Imagem"), IMAGE_FILE);
		await user.upload(await openPicker(user, form, "Vídeo"), VIDEO_FILE);

		const items = within(pendingList(form)).getAllByRole("listitem");
		expect(items.map((item) => item.querySelector("p")?.textContent)).toEqual([
			"quarto.png",
			"alongamento.mp4",
		]);
		expect(items[0].querySelector("img")?.getAttribute("src")).toContain(
			"file-image",
		);
		expect(items[1].querySelector("img")).toBeNull();
	});

	it("recusa arquivo de outro tipo ou não suportado, com o nome de cada recusa, e aceita os outros", async () => {
		const { handlers } = moduleBackend([]);
		openWellbeingPage(handlers);
		const { user, form } = await openEditForm();
		const input = await openPicker(user, form, "PDF");

		dropFiles(input, [
			new File(["oi"], "notas.txt", { type: "text/plain" }),
			IMAGE_FILE,
			PDF_FILE,
		]);

		const alert = await within(form).findByRole("alert");
		expect(alert).toHaveTextContent("Alguns arquivos não foram adicionados:");
		expect(
			within(alert)
				.getAllByRole("listitem")
				.map((item) => item.textContent),
		).toEqual([
			`notas.txt: ${UNSUPPORTED_MESSAGE}`,
			"quarto.png: O arquivo não é um PDF.",
		]);
		expect(input).toHaveAttribute("aria-invalid", "true");
		expect(within(pendingList(form)).getAllByRole("listitem")).toHaveLength(1);

		// Trocar o tipo limpa as recusas do tipo anterior.
		await openPicker(user, form, "Imagem");
		expect(within(form).queryByRole("alert")).not.toBeInTheDocument();
	});

	it.each([
		[
			"Vídeo",
			"video.mp4",
			"video/mp4",
			500,
			"O vídeo deve ter no máximo 500 MB.",
		],
		[
			"PDF",
			"guia.pdf",
			"application/pdf",
			50,
			"O PDF deve ter no máximo 50 MB.",
		],
		[
			"Imagem",
			"foto.jpg",
			"image/jpeg",
			10,
			"A imagem deve ter no máximo 10 MB.",
		],
	] as const)(
		"no tipo %s, recusa %s acima do limite e aceita no limite exato",
		async (type, name, mimeType, limitMb, message) => {
			const { handlers } = moduleBackend([]);
			openWellbeingPage(handlers);
			const { user, form } = await openEditForm();
			const input = await openPicker(user, form, type);

			dropFiles(input, [fileOfSize(name, mimeType, limitMb * 1024 * 1024 + 1)]);

			expect(await within(form).findByRole("alert")).toHaveTextContent(message);
			expect(
				within(form).queryByRole("list", { name: "Anexos a enviar" }),
			).not.toBeInTheDocument();

			dropFiles(input, [fileOfSize(name, mimeType, limitMb * 1024 * 1024)]);

			expect(within(form).queryByRole("alert")).not.toBeInTheDocument();
			expect(within(pendingList(form)).getByText(name)).toBeVisible();
		},
	);

	it("miniatura que não carrega volta ao ícone de imagem do design", async () => {
		const { handlers } = moduleBackend([IMAGE_MEDIA]);
		openWellbeingPage(handlers);
		const { form } = await openEditForm();
		const [item] = within(await attachmentList(form)).getAllByRole("listitem");

		fireEvent.error(item.querySelector("img") as HTMLImageElement);

		expect(item.querySelector("img")?.getAttribute("src")).toContain(
			"file-image",
		);
	});

	it("mídia sem tamanho calculado mostra só a data, e PDF de 1 página fica no singular", async () => {
		const { handlers } = moduleBackend([
			{ ...PDF_MEDIA, size_bytes: null, page_count: 1 },
			{ ...IMAGE_MEDIA, size_bytes: null },
		]);
		openWellbeingPage(handlers);
		const { form } = await openEditForm();
		const items = within(await attachmentList(form)).getAllByRole("listitem");

		expect(
			within(items[0]).getByText("Enviado dia 05/03/2026 · 1 página"),
		).toBeVisible();
		expect(within(items[1]).getByText("Enviado dia 06/03/2026")).toBeVisible();
	});
});

describe("rota /wellbeing — anexos enviados no Salvar", () => {
	it("no cadastro, salva o conteúdo e envia um anexo por vez, dizendo qual está subindo", async () => {
		const pendingFirst = deferredResponse();
		let created = false;
		let uploads = 0;
		const { fetchMock } = openWellbeingPage({
			...categoriesList,
			[MODULES_ROUTE]: () =>
				jsonResponse(200, pageOf(created ? [CREATED_MODULE] : [])),
			[CREATE_MODULE_ROUTE]: () => {
				created = true;
				return jsonResponse(201, CREATED_MODULE);
			},
			[UPLOAD_CREATED]: () => {
				uploads += 1;
				return uploads === 1
					? pendingFirst.promise
					: jsonResponse(201, UPLOADED_MEDIA);
			},
		});
		const { user, form } = await openFilledCreateForm();
		await user.upload(await openPicker(user, form, "PDF"), PDF_FILE);
		await user.upload(await openPicker(user, form, "Imagem"), IMAGE_FILE);
		await clickSave(user, form);

		expect(
			await within(form).findByRole("progressbar", {
				name: "Enviando rotina.pdf (1 de 2)…",
			}),
		).toBeInTheDocument();
		// O progresso também é anunciado em texto, fora da área de envio.
		expect(
			within(form).getByText("Enviando rotina.pdf (1 de 2)…"),
		).toBeVisible();
		expect(
			within(form).getByRole("button", { name: "Enviando…" }),
		).toBeDisabled();
		expect(
			within(pendingList(form)).getByRole("button", {
				name: "Descartar rotina.pdf",
			}),
		).toBeDisabled();
		expect(
			within(form).getByRole("combobox", { name: "Tipo de material" }),
		).toBeDisabled();

		pendingFirst.resolve(jsonResponse(201, UPLOADED_MEDIA));

		await waitFor(() => expect(form).not.toBeInTheDocument());
		expect(
			screen.getByText("Conteúdo Respiração guiada cadastrado."),
		).toBeInTheDocument();
		const bodies = requestsTo(fetchMock, UPLOAD_CREATED).map(
			({ body }) => body as FormData,
		);
		expect(bodies.map((body) => [...body.keys()])).toEqual([
			["kind", "file"],
			["kind", "file"],
		]);
		expect(bodies.map((body) => body.get("kind"))).toEqual(["PDF", "IMAGE"]);
		expect(bodies.map((body) => body.get("file"))).toEqual([
			PDF_FILE,
			IMAGE_FILE,
		]);
	});

	it("na edição, envia depois do PATCH e trava a remoção dos anexos salvos enquanto envia", async () => {
		const pendingUpload = deferredResponse();
		const { handlers } = moduleBackend([PDF_MEDIA]);
		const { fetchMock } = openWellbeingPage({
			...handlers,
			[UPLOAD]: () => pendingUpload.promise,
		});
		const { user, form } = await openEditForm();
		await attachmentList(form);
		await user.upload(await openPicker(user, form, "Vídeo"), VIDEO_FILE);
		await clickSave(user, form);

		expect(
			await within(form).findByRole("progressbar", {
				name: "Enviando alongamento.mp4…",
			}),
		).toBeInTheDocument();
		expect(requestsTo(fetchMock, UPDATE)).toHaveLength(1);
		expect(
			within(form).getByRole("button", {
				name: "Remover anexo guia-do-sono.pdf",
			}),
		).toBeDisabled();

		pendingUpload.resolve(jsonResponse(201, UPLOADED_MEDIA));

		await waitFor(() => expect(form).not.toBeInTheDocument());
		expect(
			screen.getByText("Conteúdo Higiene do sono atualizado."),
		).toBeInTheDocument();
		expect(
			(requestsTo(fetchMock, UPLOAD)[0].body as FormData).get("kind"),
		).toBe("VIDEO");
	});

	it("recusa parcial: o conteúdo fica salvo e só os recusados ficam, com o motivo, para tentar de novo", async () => {
		const { handlers, media } = moduleBackend([]);
		let attempts = 0;
		const { fetchMock } = openWellbeingPage({
			...handlers,
			[UPLOAD]: (request) => {
				const file = (request.body as FormData).get("file") as File;
				if (file.name === "quarto.png") {
					attempts += 1;
					if (attempts === 1) {
						return errorResponse(400, "VALIDATION", "Dados inválidos.", {
							file: ["O arquivo enviado não é do tipo informado (imagem)."],
						});
					}
				}
				if (file.name === "alongamento.mp4") {
					return errorResponse(
						500,
						"INTERNAL_ERROR",
						"Erro interno do servidor.",
					);
				}
				media.push(UPLOADED_MEDIA);
				return jsonResponse(201, UPLOADED_MEDIA);
			},
		});
		const { user, form } = await openEditForm();
		await user.upload(await openPicker(user, form, "PDF"), PDF_FILE);
		await user.upload(await openPicker(user, form, "Imagem"), IMAGE_FILE);
		await user.upload(await openPicker(user, form, "Vídeo"), VIDEO_FILE);
		await clickSave(user, form);

		expect(await within(form).findByRole("alert")).toHaveTextContent(
			"Conteúdo Higiene do sono atualizado, mas 2 arquivos não foram enviados.",
		);
		expect(form).toBeInTheDocument();
		// O enviado sai da lista a enviar e aparece entre os enviados.
		expect(
			within(await attachmentList(form)).getByText("rotina.pdf"),
		).toBeInTheDocument();
		const items = within(pendingList(form)).getAllByRole("listitem");
		expect(items).toHaveLength(2);
		expect(
			within(items[0]).getByText(
				"Não enviado: O arquivo enviado não é do tipo informado (imagem).",
			),
		).toBeVisible();
		expect(
			within(items[1]).getByText("Não enviado: Erro interno do servidor."),
		).toBeVisible();

		// Descarta o vídeo e tenta de novo só a imagem.
		await user.click(
			within(items[1]).getByRole("button", {
				name: "Descartar alongamento.mp4",
			}),
		);
		await clickSave(user, form);

		await waitFor(() => expect(form).not.toBeInTheDocument());
		expect(
			requestsTo(fetchMock, UPLOAD).map(
				({ body }) => ((body as FormData).get("file") as File).name,
			),
		).toEqual(["rotina.pdf", "quarto.png", "alongamento.mp4", "quarto.png"]);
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
			await within(form).findByText("Nenhum anexo enviado ainda."),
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

	it("a confirmação da remoção some ao escolher outro arquivo", async () => {
		const { handlers, media } = moduleBackend([PDF_MEDIA]);
		openWellbeingPage({
			...handlers,
			[DELETE_PDF]: () => {
				media.splice(0, 1);
				return jsonResponse(204);
			},
		});
		const { user, form } = await openEditForm();
		const confirmation = await openRemoveDialog(user, form);
		await user.click(
			within(confirmation).getByRole("button", { name: "Remover" }),
		);
		await within(form).findByText("Anexo guia-do-sono.pdf removido.");

		await user.upload(await openPicker(user, form, "PDF"), PDF_FILE);

		expect(
			within(form).queryByText("Anexo guia-do-sono.pdf removido."),
		).not.toBeInTheDocument();
	});
});
