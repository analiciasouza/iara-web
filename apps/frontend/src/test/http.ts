import { vi } from "vitest";
import type { Me } from "#/api/auth";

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

export const ADMIN_ME: Me = {
	id: "8a6e0f1c-0000-4000-8000-000000000001",
	email: "admin@escola.com",
	name: "Ana Admin",
	role: "ADMIN",
	is_active: true,
	memberships: [],
};

export const TEACHER_ME: Me = {
	...ADMIN_ME,
	id: "8a6e0f1c-0000-4000-8000-000000000002",
	email: "prof@escola.com",
	name: "Paulo Professor",
	role: "TEACHER",
};
