import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Label } from "./label";
import { RadioGroup, RadioGroupItem } from "./radio-group";

function renderGroup(onValueChange = vi.fn()) {
	render(
		<>
			<span id="category">Categoria</span>
			<RadioGroup aria-labelledby="category" onValueChange={onValueChange}>
				<RadioGroupItem id="sleep" value="sleep" />
				<Label htmlFor="sleep">Sono</Label>
				<RadioGroupItem id="breathing" value="breathing" />
				<Label htmlFor="breathing">Respiração</Label>
			</RadioGroup>
		</>,
	);
	return onValueChange;
}

describe("RadioGroup", () => {
	it("é um grupo rotulado de opções, sem nenhuma marcada de início", () => {
		renderGroup();

		const group = screen.getByRole("radiogroup", { name: "Categoria" });
		expect(group).toBeInTheDocument();
		expect(screen.getByRole("radio", { name: "Sono" })).not.toBeChecked();
		expect(screen.getByRole("radio", { name: "Respiração" })).not.toBeChecked();
	});

	it("marca a opção clicada pelo rótulo", async () => {
		const user = userEvent.setup();
		const onValueChange = renderGroup();

		await user.click(screen.getByText("Respiração"));

		expect(onValueChange).toHaveBeenCalledExactlyOnceWith("breathing");
		expect(screen.getByRole("radio", { name: "Respiração" })).toBeChecked();
		expect(screen.getByRole("radio", { name: "Sono" })).not.toBeChecked();
	});

	it("opera só pelo teclado: Tab entra no grupo e a seta troca a opção", async () => {
		const user = userEvent.setup();
		const onValueChange = renderGroup();

		await user.tab();
		expect(screen.getByRole("radio", { name: "Sono" })).toHaveFocus();
		// A seta fica pressionada até a opção mudar, como num teclado de verdade.
		await user.keyboard("{ArrowRight>}");

		await waitFor(() =>
			expect(onValueChange).toHaveBeenLastCalledWith("breathing"),
		);
		expect(screen.getByRole("radio", { name: "Respiração" })).toHaveFocus();
	});
});
