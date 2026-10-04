import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ADMIN_ONLY_MESSAGE } from "#/auth/session";
import { clearTokens, hasSession, setTokens } from "#/auth/storage";
import {
	ADMIN_ME,
	errorResponse,
	jsonResponse,
	mockFetch,
	requestsTo,
	TEACHER_ME,
} from "#/test/http";
import { renderApp } from "#/test/render-app";

vi.mock("@tanstack/react-devtools", () => ({ TanStackDevtools: () => null }));

const LOGOUT = "POST /api/v1/auth/logout/";

function startAdminSession() {
	setTokens({ access: "a-1", refresh: "r-1" });
	return mockFetch(({ route }) =>
		route === LOGOUT
			? new Response(null, { status: 204 })
			: jsonResponse(200, ADMIN_ME),
	);
}

async function expectLoginPage() {
	expect(
		await screen.findByRole("heading", { name: "Entrar no painel" }),
	).toBeInTheDocument();
}

describe("guarda de rota", () => {
	it("sem sessão, manda para /login", async () => {
		const router = renderApp("/");

		await expectLoginPage();
		expect(router.state.location.pathname).toBe("/login");
	});

	it("recusa sessão de quem não é ADMIN, limpa a sessão e explica em pt-BR", async () => {
		setTokens({ access: "a-1", refresh: "r-1" });
		mockFetch(() => jsonResponse(200, TEACHER_ME));
		renderApp("/");

		await expectLoginPage();
		expect(screen.getByRole("alert")).toHaveTextContent(ADMIN_ONLY_MESSAGE);
		expect(hasSession()).toBe(false);
	});

	it("manda para /login quando o refresh é recusado ao buscar o perfil", async () => {
		setTokens({ access: "expirado", refresh: "r-1" });
		mockFetch(() =>
			errorResponse(401, "UNAUTHENTICATED", "Token inválido ou expirado."),
		);
		renderApp("/");

		await expectLoginPage();
		expect(hasSession()).toBe(false);
	});

	it("mostra erro em pt-BR quando o perfil falha por outro motivo, e permite tentar de novo", async () => {
		setTokens({ access: "a-1", refresh: "r-1" });
		let meAttempts = 0;
		mockFetch(() => {
			meAttempts += 1;
			return meAttempts === 1
				? errorResponse(403, "FORBIDDEN", "Você não tem permissão.")
				: jsonResponse(200, ADMIN_ME);
		});
		const user = userEvent.setup();
		renderApp("/");

		expect(
			await screen.findByRole("heading", { name: "Algo deu errado" }),
		).toBeInTheDocument();
		expect(screen.getByRole("alert")).toHaveTextContent(
			"Você não tem permissão.",
		);

		await user.click(screen.getByRole("button", { name: "Tentar novamente" }));

		expect(
			await screen.findByRole("heading", { name: "Dashboard" }),
		).toBeInTheDocument();
	});
});

describe("layout autenticado", () => {
	it("mostra a navegação entre as telas do painel e o nome do admin", async () => {
		startAdminSession();
		renderApp("/");

		const nav = await screen.findByRole("navigation", {
			name: "Navegação principal",
		});
		expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute(
			"aria-current",
			"page",
		);
		expect(screen.getByRole("link", { name: "Professores" })).toHaveAttribute(
			"href",
			"/teachers",
		);
		expect(screen.getByRole("link", { name: "Bem-estar" })).toHaveAttribute(
			"href",
			"/wellbeing",
		);
		expect(nav).toBeInTheDocument();
		expect(await screen.findByText(ADMIN_ME.name)).toBeInTheDocument();
	});

	it.each([
		["Professores", "/teachers"],
		["Bem-estar", "/wellbeing"],
	])(
		"o menu leva à tela %s sem recarregar a página e marca o link ativo",
		async (name, path) => {
			const fetchMock = startAdminSession();
			const user = userEvent.setup();
			const router = renderApp("/");
			await screen.findByRole("heading", { name: "Dashboard" });

			await user.click(screen.getByRole("link", { name }));

			expect(await screen.findByRole("heading", { name })).toBeInTheDocument();
			expect(router.state.location.pathname).toBe(path);
			expect(screen.getByRole("link", { name })).toHaveAttribute(
				"aria-current",
				"page",
			);
			expect(
				screen.getByRole("link", { name: "Dashboard" }),
			).not.toHaveAttribute("aria-current");
			// Navegação no cliente: o perfil em cache não é buscado de novo.
			expect(requestsTo(fetchMock, "GET /api/v1/auth/me/")).toHaveLength(1);
		},
	);

	it.each(["/teachers", "/wellbeing"])(
		"%s também fica atrás da guarda",
		async (path) => {
			const router = renderApp(path);

			await expectLoginPage();
			expect(router.state.location.pathname).toBe("/login");
		},
	);

	it("sair revoga o refresh no backend e volta para o login", async () => {
		const fetchMock = startAdminSession();
		const user = userEvent.setup();
		const router = renderApp("/");

		await user.click(await screen.findByRole("button", { name: "Sair" }));

		await expectLoginPage();
		expect(router.state.location.pathname).toBe("/login");
		expect(requestsTo(fetchMock, LOGOUT)[0].body).toEqual({ refresh: "r-1" });
		expect(hasSession()).toBe(false);
	});

	it("volta para o login quando a sessão acaba com a tela aberta", async () => {
		startAdminSession();
		renderApp("/");
		await screen.findByRole("heading", { name: "Dashboard" });

		act(() => clearTokens());

		await expectLoginPage();
	});

	it("mostra página não encontrada em pt-BR para rota inexistente", async () => {
		startAdminSession();
		renderApp("/rota-que-nao-existe");

		expect(
			await screen.findByRole("heading", { name: "Página não encontrada" }),
		).toBeInTheDocument();
		expect(
			screen.getByRole("link", { name: "Voltar ao início" }),
		).toHaveAttribute("href", "/");
	});
});
