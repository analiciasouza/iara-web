import { describe, expect, it, vi } from "vitest";
import { getAccessToken, getRefreshToken, setTokens } from "#/auth/storage";
import {
	ADMIN_ME,
	errorResponse,
	jsonResponse,
	mockFetch,
	requestsTo,
} from "#/test/http";
import { apiClient } from "./client";
import { ApiError } from "./errors";

const ME = "GET /api/v1/auth/me/";
const REFRESH = "POST /api/v1/auth/token/refresh/";

function deferred<T>() {
	let resolve!: (value: T) => void;
	const promise = new Promise<T>((res) => {
		resolve = res;
	});
	return { promise, resolve };
}

describe("apiClient — requisição", () => {
	it("monta a URL com o host de VITE_API_BASE_URL e envia Bearer e Accept", async () => {
		setTokens({ access: "access-1", refresh: "refresh-1" });
		const fetchMock = mockFetch(() => jsonResponse(200, ADMIN_ME));

		await expect(apiClient.get("/api/v1/auth/me/")).resolves.toEqual(ADMIN_ME);

		const [request] = requestsTo(fetchMock, ME);
		expect(request.url.href).toBe("http://api.test/api/v1/auth/me/");
		expect(request.headers.get("Authorization")).toBe("Bearer access-1");
		expect(request.headers.get("Accept")).toBe("application/json");
	});

	it("ignora barra final no host configurado", async () => {
		vi.stubEnv("VITE_API_BASE_URL", "http://api.test/");
		const fetchMock = mockFetch(() => jsonResponse(200, ADMIN_ME));

		await apiClient.get("/api/v1/auth/me/");

		expect(requestsTo(fetchMock, ME)[0].url.href).toBe(
			"http://api.test/api/v1/auth/me/",
		);
	});

	it("falha com mensagem clara quando VITE_API_BASE_URL não está definida", async () => {
		vi.stubEnv("VITE_API_BASE_URL", "");
		const fetchMock = mockFetch(() => jsonResponse(200, ADMIN_ME));

		await expect(apiClient.get("/api/v1/auth/me/")).rejects.toThrow(
			"VITE_API_BASE_URL não está definida",
		);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("serializa corpo JSON com Content-Type", async () => {
		const fetchMock = mockFetch(() => new Response(null, { status: 204 }));

		await expect(
			apiClient.post("/api/v1/auth/logout/", { body: { refresh: "r-1" } }),
		).resolves.toBeUndefined();

		const [request] = requestsTo(fetchMock, "POST /api/v1/auth/logout/");
		expect(request.headers.get("Content-Type")).toBe("application/json");
		expect(request.body).toEqual({ refresh: "r-1" });
	});

	it("envia FormData sem forçar Content-Type, para o browser definir o boundary", async () => {
		const fetchMock = mockFetch(() => jsonResponse(201, {}));
		const formData = new FormData();
		formData.append("file", new Blob(["x"]), "audio.mp3");

		await apiClient.post("/api/v1/wellbeing/modules/{id}/media/", {
			params: { id: "mod-1" },
			body: formData,
		});

		const [request] = requestsTo(
			fetchMock,
			"POST /api/v1/wellbeing/modules/mod-1/media/",
		);
		expect(request.body).toBe(formData);
		expect(request.headers.has("Content-Type")).toBe(false);
	});

	it("substitui parâmetros de rota e monta a querystring sem valores vazios", async () => {
		const fetchMock = mockFetch(() =>
			jsonResponse(200, { count: 0, results: [] }),
		);

		await apiClient.get("/api/v1/teachers/{id}/", {
			params: { id: "a b/c" },
		});
		await apiClient.get("/api/v1/teachers/", {
			query: { page: 2 },
		});
		await apiClient.get("/api/v1/teachers/", {
			query: { page: 3, page_size: undefined },
		});

		const urls = fetchMock.mock.calls.map(([input]) => String(input));
		expect(urls).toEqual([
			"http://api.test/api/v1/teachers/a%20b%2Fc/",
			"http://api.test/api/v1/teachers/?page=2",
			"http://api.test/api/v1/teachers/?page=3",
		]);
	});

	it("repete a chave da querystring para valores em lista", async () => {
		const fetchMock = mockFetch(() => jsonResponse(200, { results: [] }));

		await apiClient.get("/api/v1/teachers/", {
			query: { page: [1, null, 2] as unknown as number },
		});

		expect(String(fetchMock.mock.calls[0][0])).toBe(
			"http://api.test/api/v1/teachers/?page=1&page=2",
		);
	});

	it("recusa caminho com parâmetro de rota ausente", async () => {
		mockFetch(() => jsonResponse(200, {}));

		await expect(
			apiClient.get("/api/v1/teachers/{id}/", {
				params: {} as { id: string },
			}),
		).rejects.toThrow("Parâmetro de rota ausente: id");
	});

	it("não envia Bearer em chamada pública", async () => {
		setTokens({ access: "access-1", refresh: "refresh-1" });
		const fetchMock = mockFetch(() =>
			jsonResponse(200, { access: "a", refresh: "r" }),
		);

		await apiClient.post("/api/v1/auth/token/", {
			body: { email: "a@b.com", password: "x" },
			auth: false,
		});

		const [request] = requestsTo(fetchMock, "POST /api/v1/auth/token/");
		expect(request.headers.has("Authorization")).toBe(false);
	});
});

describe("apiClient — erros", () => {
	it("traduz o envelope de erro em ApiError", async () => {
		mockFetch(() =>
			errorResponse(400, "VALIDATION", "Dados inválidos.", {
				email: ["E-mail já cadastrado."],
			}),
		);

		const error = await apiClient
			.post("/api/v1/teachers/", {
				body: { email: "a@b.com", name: "A" },
			})
			.catch((caught: unknown) => caught);

		expect(error).toBeInstanceOf(ApiError);
		expect(error).toMatchObject({
			status: 400,
			code: "VALIDATION",
			details: { email: ["E-mail já cadastrado."] },
		});
	});

	it("tolera corpo de erro que não é JSON", async () => {
		mockFetch(() => new Response("<html>Bad gateway</html>", { status: 502 }));

		await expect(apiClient.get("/api/v1/auth/me/")).rejects.toMatchObject({
			status: 502,
			code: "INTERNAL_ERROR",
		});
	});

	it("não tenta refresh quando a chamada pública devolve 401", async () => {
		const fetchMock = mockFetch(() =>
			errorResponse(401, "UNAUTHENTICATED", "Usuário e/ou senha incorreto(s)"),
		);

		await expect(
			apiClient.post("/api/v1/auth/token/", {
				body: { email: "a@b.com", password: "errada" },
				auth: false,
			}),
		).rejects.toMatchObject({ message: "Usuário e/ou senha incorreto(s)" });
		expect(requestsTo(fetchMock, REFRESH)).toHaveLength(0);
	});
});

describe("apiClient — fila de refresh", () => {
	function mockExpiredAccess(refreshGate?: Promise<void>) {
		setTokens({ access: "old", refresh: "refresh-1" });
		return mockFetch(async ({ route, headers }) => {
			if (route === REFRESH) {
				await refreshGate;
				return jsonResponse(200, { access: "new", refresh: "refresh-2" });
			}
			return headers.get("Authorization") === "Bearer new"
				? jsonResponse(200, ADMIN_ME)
				: errorResponse(401, "UNAUTHENTICATED", "Token expirado.");
		});
	}

	it("em 401, renova o par e reenvia a chamada com o access novo", async () => {
		const fetchMock = mockExpiredAccess();

		await expect(apiClient.get("/api/v1/auth/me/")).resolves.toEqual(ADMIN_ME);

		const [refreshRequest] = requestsTo(fetchMock, REFRESH);
		expect(refreshRequest.body).toEqual({ refresh: "refresh-1" });
		expect(refreshRequest.headers.has("Authorization")).toBe(false);
		expect(
			requestsTo(fetchMock, ME).map((r) => r.headers.get("Authorization")),
		).toEqual(["Bearer old", "Bearer new"]);
		expect(getAccessToken()).toBe("new");
		expect(getRefreshToken()).toBe("refresh-2");
	});

	it("vários 401 simultâneos disparam um único refresh e todas as chamadas são reenviadas", async () => {
		const fetchMock = mockExpiredAccess();

		const results = await Promise.all([
			apiClient.get("/api/v1/auth/me/"),
			apiClient.get("/api/v1/auth/me/"),
			apiClient.get("/api/v1/auth/me/"),
		]);

		expect(results).toEqual([ADMIN_ME, ADMIN_ME, ADMIN_ME]);
		expect(requestsTo(fetchMock, REFRESH)).toHaveLength(1);
		expect(requestsTo(fetchMock, ME)).toHaveLength(6);
	});

	it("segura chamada nova enquanto o refresh está em voo", async () => {
		const gate = deferred<void>();
		const fetchMock = mockExpiredAccess(gate.promise);

		const first = apiClient.get("/api/v1/auth/me/");
		await vi.waitFor(() =>
			expect(requestsTo(fetchMock, REFRESH)).toHaveLength(1),
		);
		const second = apiClient.get("/api/v1/auth/me/");
		gate.resolve();

		await expect(Promise.all([first, second])).resolves.toHaveLength(2);
		// A segunda chamada sai uma vez só, já com o access novo.
		expect(
			requestsTo(fetchMock, ME).map((r) => r.headers.get("Authorization")),
		).toEqual(["Bearer old", "Bearer new", "Bearer new"]);
	});

	it("reenvia sem novo refresh quando o par já foi trocado durante a chamada", async () => {
		setTokens({ access: "old", refresh: "refresh-1" });
		const fetchMock = mockFetch(({ route, headers }) => {
			if (route === ME && headers.get("Authorization") === "Bearer old") {
				// Outra chamada concluiu o refresh enquanto esta estava em voo.
				setTokens({ access: "new", refresh: "refresh-2" });
				return errorResponse(401, "UNAUTHENTICATED", "Token expirado.");
			}
			return jsonResponse(200, ADMIN_ME);
		});

		await expect(apiClient.get("/api/v1/auth/me/")).resolves.toEqual(ADMIN_ME);
		expect(requestsTo(fetchMock, REFRESH)).toHaveLength(0);
	});

	it("refresh recusado limpa a sessão e devolve o 401 original", async () => {
		setTokens({ access: "old", refresh: "refresh-1" });
		const fetchMock = mockFetch(() =>
			errorResponse(401, "UNAUTHENTICATED", "Token inválido ou expirado."),
		);

		await expect(apiClient.get("/api/v1/auth/me/")).rejects.toMatchObject({
			status: 401,
			code: "UNAUTHENTICATED",
		});
		expect(requestsTo(fetchMock, REFRESH)).toHaveLength(1);
		expect(requestsTo(fetchMock, ME)).toHaveLength(1);
		expect(getAccessToken()).toBeNull();
		expect(getRefreshToken()).toBeNull();
	});
});

describe("apiClient — download", () => {
	const EXPORT = "GET /api/v1/reports/teachers/export/";

	function csvResponse(headers: Record<string, string> = {}) {
		return new Response("Professor;E-mail\n", {
			status: 200,
			headers: { "Content-Type": "text/csv; charset=utf-8", ...headers },
		});
	}

	it("pede o tipo do arquivo com Bearer e devolve o conteúdo e o nome do backend", async () => {
		setTokens({ access: "access-1", refresh: "refresh-1" });
		const fetchMock = mockFetch(() =>
			csvResponse({
				"Content-Disposition":
					'attachment; filename="relatorio-professores-2026-10-25.csv"',
			}),
		);

		const file = await apiClient.download(
			"/api/v1/reports/teachers/export/",
			"text/csv",
			{ query: { start_date: "2026-10-01" } },
		);

		expect(await file.blob.text()).toBe("Professor;E-mail\n");
		expect(file.filename).toBe("relatorio-professores-2026-10-25.csv");
		const [request] = requestsTo(fetchMock, EXPORT);
		expect(request.headers.get("Accept")).toBe("text/csv, application/json");
		expect(request.headers.get("Authorization")).toBe("Bearer access-1");
		expect(request.url.searchParams.get("start_date")).toBe("2026-10-01");
	});

	it("sem Content-Disposition exposto, o nome fica a cargo de quem chamou", async () => {
		mockFetch(() => csvResponse());

		const file = await apiClient.download(
			"/api/v1/reports/teachers/export/",
			"text/csv",
		);

		expect(file.filename).toBeUndefined();
	});

	it("traduz o envelope de erro como nas chamadas JSON", async () => {
		mockFetch(() =>
			errorResponse(400, "VALIDATION", "Dados inválidos.", {
				end_date: ["A data final deve ser igual ou posterior à inicial."],
			}),
		);

		await expect(
			apiClient.download("/api/v1/reports/teachers/export/", "text/csv"),
		).rejects.toMatchObject({ status: 400, code: "VALIDATION" });
	});
});
