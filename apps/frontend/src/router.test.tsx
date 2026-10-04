import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderApp } from "#/test/render-app";

// Devtools é só de desenvolvimento (o plugin devtools-vite o remove do build) e
// o bundle "node" dele quebra no unmount fora do browser — fica fora do teste.
vi.mock("@tanstack/react-devtools", () => ({ TanStackDevtools: () => null }));

describe("getRouter", () => {
	it("renderiza o shell em pt-BR com o rodapé do painel", async () => {
		renderApp("/login");

		expect(
			await screen.findByRole("heading", { name: "Entrar no painel" }),
		).toBeInTheDocument();
		expect(document.documentElement).toHaveAttribute("lang", "pt-BR");
		expect(screen.getByRole("contentinfo")).toHaveTextContent(
			"Painel administrativo",
		);
	});
});
