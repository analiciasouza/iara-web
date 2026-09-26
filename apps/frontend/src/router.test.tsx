import { RouterProvider } from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { getRouter } from "./router";

// Devtools é só de desenvolvimento (o plugin devtools-vite o remove do build) e
// o bundle "node" dele quebra no unmount fora do browser — fica fora do teste.
vi.mock("@tanstack/react-devtools", () => ({ TanStackDevtools: () => null }));

describe("getRouter", () => {
	it("renderiza o shell, o layout e o placeholder do dashboard na rota /", async () => {
		// O shell renderiza <html>, então o container é o próprio document.
		render(<RouterProvider router={getRouter()} />, { container: document });

		expect(
			await screen.findByRole("heading", { name: "Dashboard" }),
		).toBeInTheDocument();
		expect(document.documentElement).toHaveAttribute("lang", "pt-BR");
		expect(
			screen.getByRole("link", { name: "Professores IA" }),
		).toHaveAttribute("href", "/");
		expect(screen.getByRole("contentinfo")).toHaveTextContent(
			"Painel administrativo",
		);
	});
});
