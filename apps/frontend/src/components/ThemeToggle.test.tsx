import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
	matchMediaListenerCount,
	setSystemPrefersDark,
} from "#/test/match-media";
import ThemeToggle from "./ThemeToggle";

const root = document.documentElement;

describe("ThemeToggle", () => {
	it("começa no modo automático seguindo o sistema quando não há tema salvo", async () => {
		setSystemPrefersDark(true);
		render(<ThemeToggle />);

		expect(
			await screen.findByRole("button", { name: /Tema: automático/ }),
		).toHaveTextContent("Automático");
		expect(root).toHaveClass("dark");
		expect(root).not.toHaveAttribute("data-theme");
		expect(root.style.colorScheme).toBe("dark");
	});

	it("ignora valor inválido no storage e cai no modo automático", async () => {
		window.localStorage.setItem("theme", "sepia");
		render(<ThemeToggle />);

		expect(await screen.findByRole("button")).toHaveTextContent("Automático");
		expect(root).toHaveClass("light");
	});

	it("restaura o tema salvo", async () => {
		window.localStorage.setItem("theme", "dark");
		render(<ThemeToggle />);

		expect(await screen.findByRole("button")).toHaveTextContent("Escuro");
		expect(root).toHaveClass("dark");
		expect(root).toHaveAttribute("data-theme", "dark");
	});

	it("alterna claro → escuro → automático e persiste a escolha", async () => {
		const user = userEvent.setup();
		window.localStorage.setItem("theme", "light");
		render(<ThemeToggle />);
		const button = await screen.findByRole("button", {
			name: "Tema: claro. Clique para mudar para escuro.",
		});

		await user.click(button);
		expect(button).toHaveTextContent("Escuro");
		expect(window.localStorage.getItem("theme")).toBe("dark");
		expect(root).toHaveAttribute("data-theme", "dark");

		await user.click(button);
		expect(button).toHaveTextContent("Automático");
		expect(window.localStorage.getItem("theme")).toBe("auto");
		expect(root).not.toHaveAttribute("data-theme");

		await user.click(button);
		expect(button).toHaveTextContent("Claro");
		expect(root).toHaveClass("light");
	});

	it("no modo automático acompanha a mudança de tema do sistema", async () => {
		render(<ThemeToggle />);
		await screen.findByRole("button", { name: /automático/ });
		expect(root).toHaveClass("light");

		setSystemPrefersDark(true);

		expect(root).toHaveClass("dark");
	});

	it("deixa de escutar o sistema fora do modo automático", async () => {
		const user = userEvent.setup();
		render(<ThemeToggle />);
		const button = await screen.findByRole("button");
		expect(matchMediaListenerCount()).toBe(1);

		await user.click(button);

		expect(matchMediaListenerCount()).toBe(0);
		setSystemPrefersDark(true);
		expect(root).toHaveClass("light");
	});
});
