import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import ConfirmDestructiveDialog from "./ConfirmDestructiveDialog";

function renderDialog(
	overrides: Partial<ComponentProps<typeof ConfirmDestructiveDialog>> = {},
) {
	const onConfirm = vi.fn();
	const onClose = vi.fn();
	render(
		<ConfirmDestructiveDialog
			title="Excluir módulo"
			description="O módulo Respiração será excluído."
			confirmLabel="Excluir"
			pendingLabel="Excluindo…"
			isPending={false}
			onConfirm={onConfirm}
			onClose={onClose}
			{...overrides}
		/>,
	);
	return { onConfirm, onClose };
}

describe("ConfirmDestructiveDialog", () => {
	it("é um alertdialog com a ação no título e a consequência na descrição", () => {
		renderDialog();

		const dialog = screen.getByRole("alertdialog", { name: "Excluir módulo" });
		expect(dialog).toHaveAccessibleDescription(
			"O módulo Respiração será excluído.",
		);
		expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
	});

	it("confirma sem fechar sozinho: quem fecha é o resultado da ação", async () => {
		const user = userEvent.setup();
		const { onConfirm, onClose } = renderDialog();

		await user.click(screen.getByRole("button", { name: "Excluir" }));

		expect(onConfirm).toHaveBeenCalledTimes(1);
		expect(onClose).not.toHaveBeenCalled();
	});

	it("fecha ao cancelar e ao pressionar Esc", async () => {
		const user = userEvent.setup();
		const { onConfirm, onClose } = renderDialog();

		await user.click(screen.getByRole("button", { name: "Cancelar" }));
		expect(onClose).toHaveBeenCalledTimes(1);

		await user.keyboard("{Escape}");
		expect(onClose).toHaveBeenCalledTimes(2);
		expect(onConfirm).not.toHaveBeenCalled();
	});

	it("durante a ação, trava os botões e não fecha com Esc", async () => {
		const user = userEvent.setup();
		const { onClose } = renderDialog({ isPending: true });

		expect(screen.getByRole("button", { name: "Excluindo…" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();

		await user.keyboard("{Escape}");
		expect(onClose).not.toHaveBeenCalled();
	});

	it("mostra o erro da tentativa anterior em um alerta", () => {
		renderDialog({ errorMessage: "Erro interno do servidor." });

		expect(screen.getByRole("alert")).toHaveTextContent(
			"Erro interno do servidor.",
		);
		expect(screen.getByRole("button", { name: "Excluir" })).toBeEnabled();
	});
});
