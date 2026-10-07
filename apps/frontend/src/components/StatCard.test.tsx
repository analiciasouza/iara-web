import { render, screen, within } from "@testing-library/react";
import { Users } from "lucide-react";
import { describe, expect, it } from "vitest";
import { StatCard, StatCardSkeleton } from "./StatCard";

describe("StatCard", () => {
	it("mostra título, valor e descrição, nomeando o cartão pelo título", () => {
		render(
			<StatCard
				title="Professores ativos"
				value="1.234"
				description="Contas de professor com acesso ativo."
				icon={Users}
			/>,
		);

		const card = screen.getByRole("article", { name: "Professores ativos" });
		expect(within(card).getByRole("heading", { level: 2 })).toHaveTextContent(
			"Professores ativos",
		);
		expect(within(card).getByText("1.234")).toBeInTheDocument();
		expect(
			within(card).getByText("Contas de professor com acesso ativo."),
		).toBeInTheDocument();
	});

	it("trata o ícone como decorativo", () => {
		const { container } = render(
			<StatCard title="Total" value="1" description="Itens" icon={Users} />,
		);

		expect(container.querySelector("svg")).toHaveAttribute(
			"aria-hidden",
			"true",
		);
	});
});

describe("StatCardSkeleton", () => {
	it("repete a forma do cartão sem expor conteúdo a leitor de tela", () => {
		const { container } = render(<StatCardSkeleton />);

		const blocks = container.querySelectorAll('[data-slot="skeleton"]');
		expect(blocks).toHaveLength(4);
		for (const block of blocks) {
			expect(block).toHaveAttribute("aria-hidden", "true");
		}
		expect(screen.queryByRole("article")).not.toBeInTheDocument();
	});
});
