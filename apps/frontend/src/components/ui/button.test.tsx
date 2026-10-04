import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "./button";

describe("Button", () => {
	it("é type=button por padrão para não submeter formulário sem querer", () => {
		render(<Button>Salvar</Button>);

		expect(screen.getByRole("button", { name: "Salvar" })).toHaveAttribute(
			"type",
			"button",
		);
	});

	it("respeita o type informado e aplica a variante", () => {
		render(
			<Button type="submit" variant="outline">
				Enviar
			</Button>,
		);

		const button = screen.getByRole("button", { name: "Enviar" });
		expect(button).toHaveAttribute("type", "submit");
		expect(button).toHaveClass("border");
	});

	it("com asChild repassa estilo ao filho sem virar <button>", () => {
		render(
			<Button asChild>
				<a href="/teachers">Professores</a>
			</Button>,
		);

		const link = screen.getByRole("link", { name: "Professores" });
		expect(link).toHaveAttribute("data-slot", "button");
		expect(link).not.toHaveAttribute("type");
	});
});
