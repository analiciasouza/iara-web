import { screen } from "@testing-library/react";
import { setTokens } from "#/auth/storage";
import {
	ADMIN_ME,
	jsonResponse,
	ME_ROUTE,
	type MockRequest,
	mockFetch,
} from "./http";
import { renderApp } from "./render-app";

type RouteHandlers = Record<
	string,
	(request: MockRequest) => Response | Promise<Response>
>;

/**
 * Abre `/teachers` com sessão de admin. Cada teste declara as rotas que espera;
 * chamada a qualquer outra rota falha o teste em vez de passar despercebida.
 */
export function openTeachersPage(handlers: RouteHandlers, path = "/teachers") {
	setTokens({ access: "a-1", refresh: "r-1" });
	const fetchMock = mockFetch((request) => {
		const handler = handlers[request.route];
		if (handler) {
			return handler(request);
		}
		if (request.route === ME_ROUTE) {
			return jsonResponse(200, ADMIN_ME);
		}
		throw new Error(`Rota não esperada no teste: ${request.route}`);
	});
	const router = renderApp(path);
	return { fetchMock, router };
}

/** Linha da tabela de um professor, pelo nome. */
export function teacherRow(name: string) {
	return screen.findByRole("row", { name: new RegExp(name) });
}
