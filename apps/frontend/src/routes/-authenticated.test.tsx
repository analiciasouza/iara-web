import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ADMIN_ONLY_MESSAGE } from "#/auth/session";
import { clearTokens, hasSession, setTokens } from "#/auth/storage";
import {
	ADMIN_ME,
	errorResponse,
	jsonResponse,
	ME_ROUTE,
	mockFetch,
	requestsTo,
	sessionResponse,
	TEACHER_ME,
} from "#/test/http";
import { renderApp } from "#/test/render-app";
import {
	EMPTY_LESSON_PLAN_REPORT,
	LESSON_PLAN_REPORT_ROUTE,
	TEACHER_USAGE_ROUTE,
} from "#/test/report-fixtures";
import {
	INSTITUTIONS_ROUTE,
	pageOf,
	TEACHERS_ROUTE,
} from "#/test/teacher-fixtures";
import { CATEGORIES_ROUTE, MODULES_ROUTE } from "#/test/wellbeing-fixtures";

vi.mock("@tanstack/react-devtools", () => ({ TanStackDevtools: () => null }));

const LOGOUT = "POST /api/v1/auth/logout/";

// As listagens que as telas internas buscam ao abrir.
const LIST_ROUTES = new Set([
	TEACHERS_ROUTE,
	TEACHER_USAGE_ROUTE,
	INSTITUTIONS_ROUTE,
	MODULES_ROUTE,
	CATEGORIES_ROUTE,
]);

function startAdminSession() {
	setTokens({ access: "a-1", refresh: "r-1" });
	return mockFetch(({ route }) => {
		if (route === LOGOUT) {
			return new Response(null, { status: 204 });
		}
		if (route === LESSON_PLAN_REPORT_ROUTE) {
			return jsonResponse(200, EMPTY_LESSON_PLAN_REPORT);
		}
		return LIST_ROUTES.has(route)
			? jsonResponse(200, pageOf([]))
			: sessionResponse(route);
	});
}

async function expectLoginPage() {
	expect(
		await screen.findByRole("heading", { name: "Entrar" }),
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
		mockFetch(({ route }) => {
			if (route !== ME_ROUTE) {
				return sessionResponse(route);
			}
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
		const links = within(nav).getAllByRole("link");
		expect(links.map((link) => link.textContent)).toEqual([
			"Dashboard",
			"Relatórios",
			"Professores",
			"Instituições",
			"Bem-estar",
		]);
		expect(links[0]).toHaveAttribute("aria-current", "page");
		expect(links[0]).toHaveAttribute("href", "/");
		expect(links[1]).toHaveAttribute("href", "/reports");
		expect(links[2]).toHaveAttribute("href", "/teachers");
		expect(links[3]).toHaveAttribute("href", "/institutions");
		expect(links[4]).toHaveAttribute("href", "/wellbeing");
		const settingsNav = screen.getByRole("navigation", {
			name: "Configurações",
		});
		expect(
			within(settingsNav).getByRole("link", { name: "Configurações" }),
		).toHaveAttribute("href", "/settings");
		expect(
			within(screen.getByRole("complementary")).getByRole("img", {
				name: "IARA",
			}),
		).toBeInTheDocument();
		expect(
			await within(screen.getByRole("banner")).findByText(ADMIN_ME.name),
		).toBeInTheDocument();
		// O nome em texto saiu da barra superior; só a logo identifica o painel.
		expect(
			within(screen.getByRole("banner")).queryByText("IARA"),
		).not.toBeInTheDocument();
	});

	it("destaca só o item ativo do menu com as cores de primary", async () => {
		startAdminSession();
		renderApp("/teachers");

		const active = await screen.findByRole("link", { name: "Professores" });
		const inactive = screen.getByRole("link", { name: "Dashboard" });
		expect(active).toHaveClass("bg-primary", "text-primary-foreground");
		expect(inactive).not.toHaveClass("bg-primary");
		expect(inactive).toHaveClass("text-foreground");
	});

	it("envolve a tela em uma região principal e no rodapé com o ano corrente", async () => {
		startAdminSession();
		renderApp("/");

		const main = await screen.findByRole("main");
		expect(
			within(main).getByRole("heading", { level: 1, name: "Dashboard" }),
		).toBeInTheDocument();
		expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
		expect(screen.getByRole("contentinfo")).toHaveTextContent(
			`© ${new Date().getFullYear()} IARA. Todos os direitos reservados.`,
		);
	});

	it("os ícones do menu são decorativos", async () => {
		startAdminSession();
		renderApp("/");

		await screen.findByRole("navigation", { name: "Navegação principal" });
		// Cinco itens do menu, Configurações e Sair.
		const icons = screen.getByRole("complementary").querySelectorAll("svg");
		expect(icons).toHaveLength(7);
		for (const icon of icons) {
			expect(icon).toHaveAttribute("aria-hidden", "true");
		}
	});

	it.each([
		["Relatórios", "/reports"],
		["Professores", "/teachers"],
		["Instituições", "/institutions"],
		["Bem-estar", "/wellbeing"],
		["Configurações", "/settings"],
	])(
		"o menu leva à tela %s sem recarregar a página e marca o link ativo",
		async (name, path) => {
			const fetchMock = startAdminSession();
			const user = userEvent.setup();
			const router = renderApp("/");
			await screen.findByRole("heading", { name: "Dashboard" });

			await user.click(screen.getByRole("link", { name }));

			expect(
				await screen.findByRole("heading", { level: 1, name }),
			).toBeInTheDocument();
			expect(router.state.location.pathname).toBe(path);
			expect(screen.getByRole("link", { name })).toHaveAttribute(
				"aria-current",
				"page",
			);
			expect(
				screen.getByRole("link", { name: "Dashboard" }),
			).not.toHaveAttribute("aria-current");
			// Navegação no cliente: o perfil em cache não é buscado de novo.
			expect(requestsTo(fetchMock, ME_ROUTE)).toHaveLength(1);
		},
	);

	it.each([
		"/reports",
		"/teachers",
		"/institutions",
		"/wellbeing",
		"/settings",
	])("%s também fica atrás da guarda", async (path) => {
		const router = renderApp(path);

		await expectLoginPage();
		expect(router.state.location.pathname).toBe("/login");
	});

	it("sair revoga o refresh no backend e volta para o login", async () => {
		const fetchMock = startAdminSession();
		const user = userEvent.setup();
		const router = renderApp("/");

		await user.click(await screen.findByRole("button", { name: "Sair" }));

		await expectLoginPage();
		// O login não herda a estrutura das telas internas.
		expect(screen.queryByRole("contentinfo")).not.toBeInTheDocument();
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
