import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ADMIN_ONLY_MESSAGE } from "#/auth/session";
import { getRefreshToken, hasSession, setTokens } from "#/auth/storage";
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

// Devtools é só de desenvolvimento e o bundle "node" dele quebra fora do browser.
vi.mock("@tanstack/react-devtools", () => ({ TanStackDevtools: () => null }));

const TOKEN = "POST /api/v1/auth/token/";

async function fillAndSubmit(email: string, password: string) {
	const user = userEvent.setup();
	await user.type(await screen.findByLabelText("E-mail"), email);
	await user.type(screen.getByLabelText("Senha"), password);
	await user.click(screen.getByRole("button", { name: "Entrar" }));
}

function mockLoginApi(tokenResponse: () => Response, me = ADMIN_ME) {
	return mockFetch(({ route }) =>
		route === TOKEN ? tokenResponse() : sessionResponse(route, me),
	);
}

describe("rota /login", () => {
	it("mostra o formulário sem a navegação do painel", async () => {
		renderApp("/login");

		expect(
			await screen.findByRole("heading", { name: "Entrar" }),
		).toBeInTheDocument();
		expect(screen.getByRole("img", { name: "IARA" })).toBeInTheDocument();
		expect(
			screen.queryByRole("navigation", { name: "Navegação principal" }),
		).not.toBeInTheDocument();
	});

	it("mostra e oculta a senha pelo botão do campo", async () => {
		const user = userEvent.setup();
		renderApp("/login");

		const passwordInput = await screen.findByLabelText("Senha");
		const toggle = screen.getByRole("button", { name: "Mostrar senha" });
		expect(passwordInput).toHaveAttribute("type", "password");
		expect(toggle).toHaveAttribute("aria-pressed", "false");

		await user.click(toggle);
		expect(passwordInput).toHaveAttribute("type", "text");
		expect(toggle).toHaveAttribute("aria-pressed", "true");

		await user.click(toggle);
		expect(passwordInput).toHaveAttribute("type", "password");
	});

	it("valida o óbvio no cliente sem chamar o backend", async () => {
		const fetchMock = mockFetch(() => jsonResponse(200, {}));
		const user = userEvent.setup();
		renderApp("/login");

		await user.click(await screen.findByRole("button", { name: "Entrar" }));

		expect(
			await screen.findByText("Informe um e-mail válido."),
		).toBeInTheDocument();
		expect(screen.getByText("Informe a senha.")).toBeInTheDocument();
		expect(screen.getByLabelText("E-mail")).toHaveAttribute(
			"aria-invalid",
			"true",
		);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("leva o erro de details do backend para o campo certo", async () => {
		mockLoginApi(() =>
			errorResponse(400, "VALIDATION", "Dados inválidos.", {
				password: ["Este campo não pode ser em branco."],
			}),
		);
		renderApp("/login");

		await fillAndSubmit("admin@escola.com", "x");

		const message = await screen.findByText(
			"Este campo não pode ser em branco.",
		);
		const passwordInput = screen.getByLabelText("Senha");
		expect(passwordInput).toHaveAttribute("aria-invalid", "true");
		expect(passwordInput).toHaveAttribute("aria-describedby", message.id);
		expect(screen.getByLabelText("E-mail")).toHaveAttribute(
			"aria-invalid",
			"false",
		);
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
	});

	it("mostra credencial inválida como erro geral com a mensagem do backend", async () => {
		mockLoginApi(() =>
			errorResponse(401, "UNAUTHENTICATED", "Usuário e/ou senha incorreto(s)"),
		);
		renderApp("/login");

		await fillAndSubmit("admin@escola.com", "errada");

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Usuário e/ou senha incorreto(s)",
		);
		expect(hasSession()).toBe(false);
	});

	it("recusa conta que não é ADMIN e não deixa sessão", async () => {
		mockLoginApi(
			() => jsonResponse(200, { access: "a-1", refresh: "r-1" }),
			TEACHER_ME,
		);
		renderApp("/login");

		await fillAndSubmit("prof@escola.com", "segredo");

		expect(await screen.findByRole("alert")).toHaveTextContent(
			ADMIN_ONLY_MESSAGE,
		);
		expect(hasSession()).toBe(false);
	});

	it("entra com ADMIN e vai para o dashboard", async () => {
		const fetchMock = mockLoginApi(() =>
			jsonResponse(200, { access: "a-1", refresh: "r-1" }),
		);
		const router = renderApp("/login");

		await fillAndSubmit("admin@escola.com", "segredo");

		expect(
			await screen.findByRole("heading", { name: "Dashboard" }),
		).toBeInTheDocument();
		expect(router.state.location.pathname).toBe("/");
		expect(getRefreshToken()).toBe("r-1");
		expect(requestsTo(fetchMock, TOKEN)[0].body).toEqual({
			email: "admin@escola.com",
			password: "segredo",
		});
		// O perfil buscado no login é reaproveitado pela guarda.
		expect(requestsTo(fetchMock, ME_ROUTE)).toHaveLength(1);
	});

	it("explica por que voltou ao login quando a guarda recusou o papel", async () => {
		renderApp("/login?reason=forbidden");

		expect(await screen.findByRole("alert")).toHaveTextContent(
			ADMIN_ONLY_MESSAGE,
		);
	});

	it("com sessão ativa, manda direto para o dashboard", async () => {
		setTokens({ access: "a-1", refresh: "r-1" });
		mockFetch(({ route }) => sessionResponse(route));
		const router = renderApp("/login");

		expect(
			await screen.findByRole("heading", { name: "Dashboard" }),
		).toBeInTheDocument();
		await waitFor(() => expect(router.state.location.pathname).toBe("/"));
	});
});
