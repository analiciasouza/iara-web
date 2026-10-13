import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FormEvent } from "react";
import { describe, expect, it, vi } from "vitest";
import FormActions from "./FormActions";

describe("FormActions", () => {
	it("submete o formulário pela ação principal e cancela sem submeter", async () => {
		const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
		const onCancel = vi.fn();
		const user = userEvent.setup();
		render(
			<form onSubmit={onSubmit}>
				<FormActions
					submitLabel="Salvar"
					pendingLabel="Salvando…"
					isPending={false}
					onCancel={onCancel}
				/>
			</form>,
		);

		await user.click(screen.getByRole("button", { name: "Cancelar" }));
		expect(onCancel).toHaveBeenCalledTimes(1);
		expect(onSubmit).not.toHaveBeenCalled();

		await user.click(screen.getByRole("button", { name: "Salvar" }));
		expect(onSubmit).toHaveBeenCalledTimes(1);
	});

	it("com formId, submete o formulário mesmo estando fora dele", async () => {
		const onSubmit = vi.fn((event: FormEvent) => event.preventDefault());
		const user = userEvent.setup();
		render(
			<>
				<form id="module-form" onSubmit={onSubmit} />
				<FormActions
					formId="module-form"
					submitLabel="Salvar"
					pendingLabel="Salvando…"
					isPending={false}
					onCancel={() => {}}
				/>
			</>,
		);

		await user.click(screen.getByRole("button", { name: "Salvar" }));

		expect(onSubmit).toHaveBeenCalledTimes(1);
	});

	it("durante o envio, indica o progresso e trava os dois botões", () => {
		render(
			<FormActions
				submitLabel="Salvar"
				pendingLabel="Salvando…"
				isPending
				onCancel={() => {}}
			/>,
		);

		expect(screen.getByRole("button", { name: "Salvando…" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();
	});

	it("no rodapé de página, os dois botões têm a largura fixa do design", () => {
		render(
			<FormActions
				variant="page"
				submitLabel="Salvar"
				pendingLabel="Salvando…"
				isPending={false}
				onCancel={() => {}}
			/>,
		);

		for (const name of ["Cancelar", "Salvar"]) {
			expect(screen.getByRole("button", { name })).toHaveClass("w-44");
		}
	});
});
