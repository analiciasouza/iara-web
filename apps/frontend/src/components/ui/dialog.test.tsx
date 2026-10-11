import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { Button } from "./button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "./dialog";

function Example() {
	const [open, setOpen] = useState(false);
	return (
		<>
			<Button onClick={() => setOpen(true)}>Abrir</Button>
			<Dialog open={open} onOpenChange={setOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Editar professor</DialogTitle>
						<DialogDescription>Altere os dados da conta.</DialogDescription>
					</DialogHeader>
				</DialogContent>
			</Dialog>
		</>
	);
}

describe("Dialog", () => {
	it("abre com título e descrição acessíveis e fecha pelo botão Fechar", async () => {
		const user = userEvent.setup();
		render(<Example />);
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Abrir" }));

		const dialog = screen.getByRole("dialog", { name: "Editar professor" });
		expect(dialog).toHaveAccessibleDescription("Altere os dados da conta.");

		await user.click(screen.getByRole("button", { name: "Fechar" }));

		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
	});

	it("fecha com Esc e devolve o foco a quem abriu", async () => {
		const user = userEvent.setup();
		render(<Example />);
		const opener = screen.getByRole("button", { name: "Abrir" });

		await user.click(opener);
		expect(screen.getByRole("dialog")).toBeInTheDocument();
		await user.keyboard("{Escape}");

		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		// O Radix devolve o foco num tick depois de desmontar o conteúdo.
		await waitFor(() => expect(opener).toHaveFocus());
	});
});
