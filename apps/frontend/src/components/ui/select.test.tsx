import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Label } from "./label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "./select";

function renderSelect(onValueChange = vi.fn()) {
	render(
		<>
			<Label htmlFor="school">Instituição</Label>
			<Select onValueChange={onValueChange}>
				<SelectTrigger id="school">
					<SelectValue placeholder="Selecione uma instituição" />
				</SelectTrigger>
				<SelectContent>
					<SelectItem value="a">Escola Aurora</SelectItem>
					<SelectItem value="b">Escola Boa Vista</SelectItem>
				</SelectContent>
			</Select>
		</>,
	);
	return onValueChange;
}

describe("Select", () => {
	it("é um combobox rotulado que mostra a dica enquanto não há valor", () => {
		renderSelect();

		const trigger = screen.getByRole("combobox", { name: "Instituição" });
		expect(trigger).toHaveTextContent("Selecione uma instituição");
		expect(trigger).toHaveAttribute("aria-expanded", "false");
	});

	it("abre a lista e escolhe uma opção com o mouse", async () => {
		const user = userEvent.setup();
		const onValueChange = renderSelect();

		await user.click(screen.getByRole("combobox", { name: "Instituição" }));
		await user.click(
			await screen.findByRole("option", { name: "Escola Boa Vista" }),
		);

		expect(onValueChange).toHaveBeenCalledWith("b");
		expect(
			screen.getByRole("combobox", { name: "Instituição" }),
		).toHaveTextContent("Escola Boa Vista");
	});

	it("opera só pelo teclado", async () => {
		const user = userEvent.setup();
		const onValueChange = renderSelect();

		await user.tab();
		expect(screen.getByRole("combobox", { name: "Instituição" })).toHaveFocus();
		await user.keyboard("{Enter}");
		await screen.findByRole("listbox");
		await user.keyboard("{ArrowDown}{Enter}");

		expect(onValueChange).toHaveBeenCalledTimes(1);
	});

	it("tem a variante preenchida, em cinza ou na cor primária", () => {
		render(
			<>
				<Select defaultValue="draft">
					<SelectTrigger aria-label="Cadastro" variant="filled-secondary">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="draft">Rascunho</SelectItem>
					</SelectContent>
				</Select>
				<Select defaultValue="draft">
					<SelectTrigger aria-label="Edição" variant="filled-primary">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="draft">Rascunho</SelectItem>
					</SelectContent>
				</Select>
			</>,
		);

		expect(screen.getByRole("combobox", { name: "Cadastro" })).toHaveClass(
			"bg-secondary",
		);
		expect(screen.getByRole("combobox", { name: "Edição" })).toHaveClass(
			"bg-primary",
		);
	});
});
