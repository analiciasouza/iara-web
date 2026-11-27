import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { setTokens } from "#/auth/storage";
import {
	errorResponse,
	jsonResponse,
	mockFetch,
	requestsTo,
} from "#/test/http";
import { createQueryWrapper } from "#/test/query-wrapper";
import { pageOf } from "#/test/teacher-fixtures";
import {
	CATEGORIES_ROUTE,
	CATEGORY_BREATHING,
	CATEGORY_SLEEP,
	CREATE_CATEGORY_ROUTE,
	CREATE_MODULE_ROUTE,
	coverRoute,
	DRAFT_MODULE,
	deleteCategoryRoute,
	deleteMediaRoute,
	MODULES_ROUTE,
	moduleRoute,
	PDF_MEDIA,
	PUBLISHED_MODULE,
	updateCategoryRoute,
	uploadMediaRoute,
} from "#/test/wellbeing-fixtures";
import { queryKeys } from "./query-keys";
import {
	useCreateWellbeingCategory,
	useCreateWellbeingModule,
	useDeleteWellbeingCategory,
	useDeleteWellbeingMedia,
	useDeleteWellbeingModule,
	useRemoveWellbeingCover,
	useSetWellbeingCover,
	useUpdateWellbeingCategory,
	useUpdateWellbeingModule,
	useUploadWellbeingMedia,
	useWellbeingCategories,
	useWellbeingModule,
	useWellbeingModules,
} from "./wellbeing";

const MODULE_ID = PUBLISHED_MODULE.id;

function startSession() {
	setTokens({ access: "a-1", refresh: "r-1" });
}

/** Wrapper com espião na invalidação, para conferir a chave de cada mutação. */
function createSpiedWrapper() {
	const { queryClient, Wrapper } = createQueryWrapper();
	const invalidate = vi.spyOn(queryClient, "invalidateQueries");
	return { invalidate, Wrapper };
}

const MODULES_INVALIDATION = { queryKey: queryKeys.wellbeingModules };

describe("useWellbeingCategories", () => {
	it("busca todas de uma vez, no teto de page_size, e guarda na chave centralizada", async () => {
		startSession();
		const page = pageOf([CATEGORY_SLEEP, CATEGORY_BREATHING]);
		const fetchMock = mockFetch(() => jsonResponse(200, page));
		const { queryClient, Wrapper } = createQueryWrapper();

		const { result } = renderHook(() => useWellbeingCategories(), {
			wrapper: Wrapper,
		});

		await waitFor(() => expect(result.current.data).toEqual(page));
		expect(queryClient.getQueryData(queryKeys.wellbeingCategories)).toEqual(
			page,
		);
		const [request] = requestsTo(fetchMock, CATEGORIES_ROUTE);
		expect(request.url.searchParams.get("page_size")).toBe("100");
		expect(request.headers.get("Authorization")).toBe("Bearer a-1");
	});

	it("expõe o erro tipado do backend", async () => {
		startSession();
		mockFetch(() => errorResponse(403, "FORBIDDEN", "Você não tem permissão."));
		const { Wrapper } = createQueryWrapper();

		const { result } = renderHook(() => useWellbeingCategories(), {
			wrapper: Wrapper,
		});

		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(result.current.error).toMatchObject({ code: "FORBIDDEN" });
	});
});

describe("useWellbeingModules", () => {
	it("busca a página pedida e guarda na chave derivada da base", async () => {
		startSession();
		const page = pageOf([PUBLISHED_MODULE, DRAFT_MODULE], 45);
		const fetchMock = mockFetch(() => jsonResponse(200, page));
		const { queryClient, Wrapper } = createQueryWrapper();

		const { result } = renderHook(
			() => useWellbeingModules({ page: 2, pageSize: 20 }),
			{ wrapper: Wrapper },
		);

		await waitFor(() => expect(result.current.data).toEqual(page));
		const [request] = requestsTo(fetchMock, MODULES_ROUTE);
		// Só os dois parâmetros que o endpoint aceita.
		expect([...request.url.searchParams.keys()]).toEqual(["page", "page_size"]);
		expect(request.url.searchParams.get("page")).toBe("2");
		expect(request.url.searchParams.get("page_size")).toBe("20");

		const listKey = queryKeys.wellbeingModuleList({ page: 2, pageSize: 20 });
		expect(queryClient.getQueryData(listKey)).toEqual(page);
		// Invalidar a base precisa alcançar todas as páginas.
		expect(listKey.slice(0, queryKeys.wellbeingModules.length)).toEqual([
			...queryKeys.wellbeingModules,
		]);
	});

	it("mantém a página anterior visível enquanto a próxima carrega", async () => {
		startSession();
		const firstPage = pageOf([PUBLISHED_MODULE], 21);
		const secondPage = pageOf([DRAFT_MODULE], 21);
		mockFetch(({ url }) =>
			jsonResponse(
				200,
				url.searchParams.get("page") === "1" ? firstPage : secondPage,
			),
		);
		const { Wrapper } = createQueryWrapper();

		const { result, rerender } = renderHook(
			({ page }) => useWellbeingModules({ page, pageSize: 20 }),
			{ wrapper: Wrapper, initialProps: { page: 1 } },
		);
		await waitFor(() => expect(result.current.data).toEqual(firstPage));

		rerender({ page: 2 });

		expect(result.current.isPlaceholderData).toBe(true);
		expect(result.current.data).toEqual(firstPage);
		await waitFor(() => expect(result.current.data).toEqual(secondPage));
	});

	it("expõe o erro tipado do backend", async () => {
		startSession();
		mockFetch(() => errorResponse(404, "NOT_FOUND", "Página inválida."));
		const { Wrapper } = createQueryWrapper();

		const { result } = renderHook(
			() => useWellbeingModules({ page: 9, pageSize: 20 }),
			{ wrapper: Wrapper },
		);

		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(result.current.error).toMatchObject({
			code: "NOT_FOUND",
			message: "Página inválida.",
		});
	});
});

describe("useWellbeingModule", () => {
	it("busca o módulo pelo id e guarda na chave de detalhe derivada da base", async () => {
		startSession();
		const fetchMock = mockFetch(() => jsonResponse(200, PUBLISHED_MODULE));
		const { queryClient, Wrapper } = createQueryWrapper();

		const { result } = renderHook(() => useWellbeingModule(MODULE_ID), {
			wrapper: Wrapper,
		});

		await waitFor(() => expect(result.current.data).toEqual(PUBLISHED_MODULE));
		expect(requestsTo(fetchMock, moduleRoute("GET", MODULE_ID))).toHaveLength(
			1,
		);
		const detailKey = queryKeys.wellbeingModuleDetail(MODULE_ID);
		expect(queryClient.getQueryData(detailKey)).toEqual(PUBLISHED_MODULE);
		expect(detailKey.slice(0, queryKeys.wellbeingModules.length)).toEqual([
			...queryKeys.wellbeingModules,
		]);
	});

	it("sem id, no cadastro, não busca nada", () => {
		startSession();
		const fetchMock = mockFetch(() => jsonResponse(200, PUBLISHED_MODULE));
		const { Wrapper } = createQueryWrapper();

		const { result } = renderHook(() => useWellbeingModule(null), {
			wrapper: Wrapper,
		});

		expect(result.current.fetchStatus).toBe("idle");
		expect(result.current.data).toBeUndefined();
		expect(fetchMock).not.toHaveBeenCalled();
	});
});

describe("useCreateWellbeingModule", () => {
	it("envia os dados do módulo, devolve o criado e invalida os módulos", async () => {
		startSession();
		const fetchMock = mockFetch(() => jsonResponse(201, DRAFT_MODULE));
		const { invalidate, Wrapper } = createSpiedWrapper();
		const input = {
			category: CATEGORY_BREATHING.id,
			title: "Pausa para respirar",
			summary: "",
			body: "",
			is_published: false,
			position: 3,
		};

		const { result } = renderHook(() => useCreateWellbeingModule(), {
			wrapper: Wrapper,
		});
		result.current.mutate(input);

		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		expect(requestsTo(fetchMock, CREATE_MODULE_ROUTE)[0].body).toEqual(input);
		expect(result.current.data).toEqual(DRAFT_MODULE);
		expect(invalidate).toHaveBeenCalledWith(MODULES_INVALIDATION);
	});

	it("não invalida nada quando o backend recusa", async () => {
		startSession();
		mockFetch(() =>
			errorResponse(400, "VALIDATION", "Dados inválidos.", {
				title: ["Este campo é obrigatório."],
			}),
		);
		const { invalidate, Wrapper } = createSpiedWrapper();

		const { result } = renderHook(() => useCreateWellbeingModule(), {
			wrapper: Wrapper,
		});
		result.current.mutate({
			category: CATEGORY_SLEEP.id,
			title: "",
			summary: "",
			body: "",
			is_published: false,
			position: 0,
		});

		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(result.current.error).toMatchObject({
			code: "VALIDATION",
			details: { title: ["Este campo é obrigatório."] },
		});
		expect(invalidate).not.toHaveBeenCalled();
	});
});

describe("useUpdateWellbeingModule", () => {
	it("faz PATCH no módulo certo e invalida os módulos", async () => {
		startSession();
		const fetchMock = mockFetch(() =>
			jsonResponse(200, { ...PUBLISHED_MODULE, is_published: false }),
		);
		const { invalidate, Wrapper } = createSpiedWrapper();

		const { result } = renderHook(() => useUpdateWellbeingModule(), {
			wrapper: Wrapper,
		});
		result.current.mutate({ id: MODULE_ID, changes: { is_published: false } });

		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		const requests = requestsTo(fetchMock, moduleRoute("PATCH", MODULE_ID));
		expect(requests).toHaveLength(1);
		expect(requests[0].body).toEqual({ is_published: false });
		expect(invalidate).toHaveBeenCalledWith(MODULES_INVALIDATION);
	});
});

describe("useDeleteWellbeingModule", () => {
	it("faz DELETE no módulo certo e invalida os módulos", async () => {
		startSession();
		const fetchMock = mockFetch(() => new Response(null, { status: 204 }));
		const { invalidate, Wrapper } = createSpiedWrapper();

		const { result } = renderHook(() => useDeleteWellbeingModule(), {
			wrapper: Wrapper,
		});
		result.current.mutate(MODULE_ID);

		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		expect(
			requestsTo(fetchMock, moduleRoute("DELETE", MODULE_ID)),
		).toHaveLength(1);
		expect(invalidate).toHaveBeenCalledWith(MODULES_INVALIDATION);
	});

	it("expõe o erro do backend sem invalidar", async () => {
		startSession();
		mockFetch(() => errorResponse(404, "NOT_FOUND", "Recurso não encontrado."));
		const { invalidate, Wrapper } = createSpiedWrapper();

		const { result } = renderHook(() => useDeleteWellbeingModule(), {
			wrapper: Wrapper,
		});
		result.current.mutate(MODULE_ID);

		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(result.current.error).toMatchObject({ code: "NOT_FOUND" });
		expect(invalidate).not.toHaveBeenCalled();
	});
});

describe("useUploadWellbeingMedia", () => {
	const file = new File(["%PDF"], "guia-do-sono.pdf", {
		type: "application/pdf",
	});

	it("envia só kind e file em multipart, sem Content-Type fixo, e invalida os módulos", async () => {
		startSession();
		const fetchMock = mockFetch(() => jsonResponse(201, PDF_MEDIA));
		const { invalidate, Wrapper } = createSpiedWrapper();

		const { result } = renderHook(() => useUploadWellbeingMedia(), {
			wrapper: Wrapper,
		});
		result.current.mutate({ moduleId: MODULE_ID, kind: "PDF", file });

		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		const [request] = requestsTo(fetchMock, uploadMediaRoute(MODULE_ID));
		const body = request.body as FormData;
		expect(body).toBeInstanceOf(FormData);
		// `caption` e `position` da mídia não são enviados: vale o padrão do backend.
		expect([...body.keys()]).toEqual(["kind", "file"]);
		expect(body.get("kind")).toBe("PDF");
		expect((body.get("file") as File).name).toBe("guia-do-sono.pdf");
		// O browser define o multipart com o boundary.
		expect(request.headers.has("Content-Type")).toBe(false);
		expect(result.current.data).toEqual(PDF_MEDIA);
		expect(invalidate).toHaveBeenCalledWith(MODULES_INVALIDATION);
	});

	it("expõe o erro de validação do backend sem invalidar", async () => {
		startSession();
		mockFetch(() =>
			errorResponse(400, "VALIDATION", "Dados inválidos.", {
				file: ["O arquivo enviado está vazio."],
			}),
		);
		const { invalidate, Wrapper } = createSpiedWrapper();

		const { result } = renderHook(() => useUploadWellbeingMedia(), {
			wrapper: Wrapper,
		});
		result.current.mutate({ moduleId: MODULE_ID, kind: "PDF", file });

		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(result.current.error).toMatchObject({
			code: "VALIDATION",
			details: { file: ["O arquivo enviado está vazio."] },
		});
		expect(invalidate).not.toHaveBeenCalled();
	});
});

describe("useDeleteWellbeingMedia", () => {
	it("faz DELETE na mídia do módulo certo e invalida os módulos", async () => {
		startSession();
		const fetchMock = mockFetch(() => new Response(null, { status: 204 }));
		const { invalidate, Wrapper } = createSpiedWrapper();

		const { result } = renderHook(() => useDeleteWellbeingMedia(), {
			wrapper: Wrapper,
		});
		result.current.mutate({ moduleId: MODULE_ID, mediaId: PDF_MEDIA.id });

		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		expect(
			requestsTo(fetchMock, deleteMediaRoute(MODULE_ID, PDF_MEDIA.id)),
		).toHaveLength(1);
		expect(invalidate).toHaveBeenCalledWith(MODULES_INVALIDATION);
	});
});

const CATEGORIES_INVALIDATION = { queryKey: queryKeys.wellbeingCategories };

describe("useCreateWellbeingCategory", () => {
	it("envia o nome, devolve a categoria criada e invalida as categorias", async () => {
		startSession();
		const fetchMock = mockFetch(() => jsonResponse(201, CATEGORY_SLEEP));
		const { invalidate, Wrapper } = createSpiedWrapper();

		const { result } = renderHook(() => useCreateWellbeingCategory(), {
			wrapper: Wrapper,
		});
		result.current.mutate({ name: "Sono" });

		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		expect(requestsTo(fetchMock, CREATE_CATEGORY_ROUTE)[0].body).toEqual({
			name: "Sono",
		});
		expect(result.current.data).toEqual(CATEGORY_SLEEP);
		expect(invalidate).toHaveBeenCalledWith(CATEGORIES_INVALIDATION);
	});
});

describe("useDeleteWellbeingCategory", () => {
	it("faz DELETE na categoria certa e invalida as categorias", async () => {
		startSession();
		const fetchMock = mockFetch(() => new Response(null, { status: 204 }));
		const { invalidate, Wrapper } = createSpiedWrapper();

		const { result } = renderHook(() => useDeleteWellbeingCategory(), {
			wrapper: Wrapper,
		});
		result.current.mutate(CATEGORY_SLEEP.id);

		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		expect(
			requestsTo(fetchMock, deleteCategoryRoute(CATEGORY_SLEEP.id)),
		).toHaveLength(1);
		expect(invalidate).toHaveBeenCalledWith(CATEGORIES_INVALIDATION);
	});

	it("expõe a recusa por conteúdo vinculado sem invalidar", async () => {
		startSession();
		mockFetch(() =>
			errorResponse(400, "VALIDATION", "Dados inválidos.", {
				modules: ["Categoria com módulos vinculados não pode ser excluída."],
			}),
		);
		const { invalidate, Wrapper } = createSpiedWrapper();

		const { result } = renderHook(() => useDeleteWellbeingCategory(), {
			wrapper: Wrapper,
		});
		result.current.mutate(CATEGORY_SLEEP.id);

		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(invalidate).not.toHaveBeenCalled();
	});
});

describe("useUpdateWellbeingCategory", () => {
	it("faz PATCH só com o que mudou e invalida as categorias", async () => {
		startSession();
		const fetchMock = mockFetch(() =>
			jsonResponse(200, { ...CATEGORY_SLEEP, is_active: false }),
		);
		const { invalidate, Wrapper } = createSpiedWrapper();

		const { result } = renderHook(() => useUpdateWellbeingCategory(), {
			wrapper: Wrapper,
		});
		result.current.mutate({
			id: CATEGORY_SLEEP.id,
			changes: { is_active: false },
		});

		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		expect(
			requestsTo(fetchMock, updateCategoryRoute(CATEGORY_SLEEP.id))[0].body,
		).toEqual({ is_active: false });
		expect(invalidate).toHaveBeenCalledWith(CATEGORIES_INVALIDATION);
	});
});

describe("useSetWellbeingCover", () => {
	const file = new File(["png"], "capa.png", { type: "image/png" });

	it("envia só cover em multipart, sem Content-Type fixo, e invalida os módulos", async () => {
		startSession();
		const fetchMock = mockFetch(() => jsonResponse(200, PUBLISHED_MODULE));
		const { invalidate, Wrapper } = createSpiedWrapper();

		const { result } = renderHook(() => useSetWellbeingCover(), {
			wrapper: Wrapper,
		});
		result.current.mutate({ moduleId: MODULE_ID, file });

		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		const [request] = requestsTo(fetchMock, coverRoute("POST", MODULE_ID));
		const body = request.body as FormData;
		expect([...body.keys()]).toEqual(["cover"]);
		expect(body.get("cover")).toBe(file);
		expect(request.headers.has("Content-Type")).toBe(false);
		expect(result.current.data).toEqual(PUBLISHED_MODULE);
		expect(invalidate).toHaveBeenCalledWith(MODULES_INVALIDATION);
	});

	it("expõe o erro de validação do backend sem invalidar", async () => {
		startSession();
		mockFetch(() =>
			errorResponse(400, "VALIDATION", "Dados inválidos.", {
				cover: ["A capa deve ser uma imagem JPEG, PNG ou WebP."],
			}),
		);
		const { invalidate, Wrapper } = createSpiedWrapper();

		const { result } = renderHook(() => useSetWellbeingCover(), {
			wrapper: Wrapper,
		});
		result.current.mutate({ moduleId: MODULE_ID, file });

		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(result.current.error).toMatchObject({ code: "VALIDATION" });
		expect(invalidate).not.toHaveBeenCalled();
	});
});

describe("useRemoveWellbeingCover", () => {
	it("faz DELETE na capa do módulo certo e invalida os módulos", async () => {
		startSession();
		const fetchMock = mockFetch(() =>
			jsonResponse(200, { ...PUBLISHED_MODULE, cover: null }),
		);
		const { invalidate, Wrapper } = createSpiedWrapper();

		const { result } = renderHook(() => useRemoveWellbeingCover(), {
			wrapper: Wrapper,
		});
		result.current.mutate(MODULE_ID);

		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		expect(requestsTo(fetchMock, coverRoute("DELETE", MODULE_ID))).toHaveLength(
			1,
		);
		expect(invalidate).toHaveBeenCalledWith(MODULES_INVALIDATION);
	});
});
