import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import FileUpload from "./FileUpload";
import { Label } from "./ui/label";

const PDF_FILE = new File(["%PDF"], "guia.pdf", { type: "application/pdf" });
const HINT =
	"Envie o documento arrastando para esta área ou selecionando no seu dispositivo.";

function renderUpload(
	overrides: Partial<ComponentProps<typeof FileUpload>> = {},
) {
	const onFileChange = vi.fn();
	const view = render(
		<>
			<Label htmlFor="attachment">Adicionar anexo</Label>
			<FileUpload
				id="attachment"
				file={null}
				onFileChange={onFileChange}
				{...overrides}
			/>
		</>,
	);
	return {
		onFileChange,
		input: screen.getByLabelText("Adicionar anexo"),
		view,
	};
}

describe("FileUpload", () => {
	it("é um campo de arquivo rotulado, descrito pela instrução da área", () => {
		const { input } = renderUpload();

		expect(input).toHaveAttribute("type", "file");
		expect(input).toHaveAccessibleDescription(HINT);
		expect(input).not.toHaveAttribute("multiple");
		expect(screen.queryByText(/Arquivo selecionado/)).not.toBeInTheDocument();
		expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
	});

	it("avisa o arquivo escolhido pelo seletor do dispositivo", async () => {
		const user = userEvent.setup();
		const { onFileChange, input } = renderUpload();

		await user.upload(input, PDF_FILE);

		expect(onFileChange).toHaveBeenCalledExactlyOnceWith(PDF_FILE);
	});

	it("é alcançável pelo teclado", async () => {
		const user = userEvent.setup();
		const { input } = renderUpload();

		await user.tab();

		expect(input).toHaveFocus();
	});

	it("ignora o seletor fechado sem escolher arquivo", () => {
		const { onFileChange, input } = renderUpload();

		fireEvent.change(input, { target: { files: [] } });

		expect(onFileChange).not.toHaveBeenCalled();
	});

	it("aceita o arquivo solto na área e destaca a área enquanto ele é arrastado", () => {
		const { onFileChange, input, view } = renderUpload();
		const area = view.container.querySelector('[data-slot="file-upload"]');

		fireEvent.dragEnter(input);
		expect(area).toHaveAttribute("data-dragging", "true");

		// Sem cancelar o dragover o browser não permite soltar.
		expect(fireEvent.dragOver(input)).toBe(false);

		fireEvent.drop(input, { dataTransfer: { files: [PDF_FILE] } });
		expect(onFileChange).toHaveBeenCalledExactlyOnceWith(PDF_FILE);
		expect(area).toHaveAttribute("data-dragging", "false");
	});

	it("tira o destaque quando o arquivo sai da área e ignora o que não é arquivo", () => {
		const { onFileChange, input, view } = renderUpload();
		const area = view.container.querySelector('[data-slot="file-upload"]');

		fireEvent.dragEnter(input);
		fireEvent.dragLeave(input);
		expect(area).toHaveAttribute("data-dragging", "false");

		fireEvent.drop(input, { dataTransfer: { files: [] } });
		expect(onFileChange).not.toHaveBeenCalled();
	});

	it("mostra o nome do arquivo escolhido", () => {
		renderUpload({ file: PDF_FILE });

		expect(
			screen.getByText("Arquivo selecionado: guia.pdf"),
		).toBeInTheDocument();
	});

	it("durante o envio, mostra progresso indeterminado e trava o campo", () => {
		const { input } = renderUpload({
			file: PDF_FILE,
			isUploading: true,
			disabled: true,
		});

		const progress = screen.getByRole("progressbar", {
			name: "Enviando arquivo…",
		});
		// Sem `value`: o fetch não informa percentual.
		expect(progress).not.toHaveAttribute("value");
		expect(input).toBeDisabled();
	});

	it("soma a mensagem de erro do campo à descrição", () => {
		render(
			<>
				<FileUpload
					aria-label="Adicionar anexo"
					aria-invalid="true"
					aria-describedby="file-error"
					file={null}
					onFileChange={() => {}}
				/>
				<p id="file-error">Selecione um arquivo.</p>
			</>,
		);

		expect(
			screen.getByLabelText("Adicionar anexo"),
		).toHaveAccessibleDescription(`${HINT} Selecione um arquivo.`);
	});
});
