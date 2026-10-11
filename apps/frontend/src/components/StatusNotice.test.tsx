import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import StatusNotice from "./StatusNotice";

describe("StatusNotice", () => {
	it("mantém a região de status vazia até haver mensagem", () => {
		const { rerender } = render(<StatusNotice message={null} />);

		// A região já existe para o leitor de tela anunciar a mensagem quando chegar.
		const region = screen.getByRole("status");
		expect(region).toBeEmptyDOMElement();

		rerender(<StatusNotice message="Professor cadastrado." />);

		expect(region).toHaveTextContent("Professor cadastrado.");
	});
});
