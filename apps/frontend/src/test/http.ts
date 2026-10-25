import { vi } from "vitest";
import type { Me } from "#/api/auth";
import type { ReportSummary } from "#/api/reports";

// Fronteira de rede dos testes: substitui o `fetch` global, o único ponto que
// o client.ts usa para falar com o backend.

export type MockRequest = {
	method: string;
	url: URL;
	/** "METHOD /caminho" — ex.: "POST /api/v1/auth/token/". */
	route: string;
	headers: Headers;
	body: unknown;
};

type Handler = (request: MockRequest) => Response | Promise<Response>;

function parseBody(body: RequestInit["body"]): unknown {
	if (typeof body === "string") {
		return JSON.parse(body);
	}
	return body ?? undefined;
}

export function mockFetch(handler: Handler) {
	const fetchMock = vi.fn(
		async (input: RequestInfo | URL, init: RequestInit = {}) => {
			const url = new URL(String(input));
			const method = init.method ?? "GET";
			return handler({
				method,
				url,
				route: `${method} ${url.pathname}`,
				headers: new Headers(init.headers),
				body: parseBody(init.body),
			});
		},
	);
	vi.stubGlobal("fetch", fetchMock);
	return fetchMock;
}

/** Resposta que só chega quando o teste mandar — para observar o carregamento. */
export function deferredResponse() {
	let settle: (response: Response) => void = () => {};
	const promise = new Promise<Response>((resolve) => {
		settle = resolve;
	});
	return { promise, resolve: (response: Response) => settle(response) };
}

export function jsonResponse(status: number, body?: unknown): Response {
	return new Response(body === undefined ? null : JSON.stringify(body), {
		status,
		headers: { "Content-Type": "application/json" },
	});
}

export function errorResponse(
	status: number,
	code: string,
	message: string,
	details: Record<string, unknown> = {},
): Response {
	return jsonResponse(status, { error: { code, message, details } });
}

/** Requisições recebidas por uma rota, para conferir corpo e cabeçalhos. */
export function requestsTo(
	fetchMock: ReturnType<typeof mockFetch>,
	route: string,
) {
	return fetchMock.mock.calls
		.map(([input, init = {}]) => {
			const url = new URL(String(input));
			return {
				route: `${init.method ?? "GET"} ${url.pathname}`,
				url,
				headers: new Headers(init.headers),
				body: parseBody(init.body),
			};
		})
		.filter((request) => request.route === route);
}

export const ME_ROUTE = "GET /api/v1/auth/me/";
export const REPORT_SUMMARY_ROUTE = "GET /api/v1/reports/summary/";
export const AI_PROVIDERS_ROUTE = "GET /api/v1/ai/providers/";

export const REPORT_SUMMARY: ReportSummary = {
	active_teachers: 1234,
	lesson_plans_generated: 5678,
	success_rate: 87.5,
};

export const ADMIN_ME: Me = {
	id: "8a6e0f1c-0000-4000-8000-000000000001",
	email: "admin@escola.com",
	name: "Ana Admin",
	role: "ADMIN",
	is_active: true,
	memberships: [],
	photo: null,
};

export const TEACHER_ME: Me = {
	...ADMIN_ME,
	id: "8a6e0f1c-0000-4000-8000-000000000002",
	email: "prof@escola.com",
	name: "Paulo Professor",
	role: "TEACHER",
};

const NO_AI_PROVIDERS = { count: 0, next: null, previous: null, results: [] };

/** Respostas de sucesso das chamadas que o painel faz ao abrir no Dashboard. */
export function sessionResponse(route: string, me: Me = ADMIN_ME): Response {
	if (route === REPORT_SUMMARY_ROUTE) {
		return jsonResponse(200, REPORT_SUMMARY);
	}
	return jsonResponse(200, route === AI_PROVIDERS_ROUTE ? NO_AI_PROVIDERS : me);
}
