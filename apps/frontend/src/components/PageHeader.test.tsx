import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import PageHeader from "./PageHeader";
import { Button } from "./ui/button";

describe("PageHeader", () => {
	it("mostra o título como h1 e a descrição, sem ação por padrão", () => {
		render(<PageHeader title="Dashboard" description="Indicadores de uso." />);

		expect(
			screen.getByRole("heading", { level: 1, name: "Dashboard" }),
		).toBeInTheDocument();
		expect(screen.getByText("Indicadores de uso.")).toBeInTheDocument();
		expect(screen.queryByRole("button")).not.toBeInTheDocument();
	});

	it("renderiza a ação da tela quando informada", () => {
		render(
			<PageHeader
				title="Professores"
				description="Contas dos professores."
				action={<Button variant="outline">Cadastrar professor</Button>}
			/>,
		);

		expect(
			screen.getByRole("button", { name: "Cadastrar professor" }),
		).toBeInTheDocument();
	});
});
