import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import DataTable, { createDataTableColumnHelper } from "./DataTable";
import { Button } from "./ui/button";

type Fruit = { id: string; name: string; stock: number };

const FRUITS: Fruit[] = [
	{ id: "f-1", name: "Caju", stock: 3 },
	{ id: "f-2", name: "Manga", stock: 12 },
];

const columnHelper = createDataTableColumnHelper<Fruit>();
const columns = columnHelper.columns([
	columnHelper.accessor("name", { header: "Nome" }),
	columnHelper.accessor("stock", {
		header: "Estoque",
		cell: ({ getValue }) => `${getValue()} caixas`,
	}),
]);

function renderTable(
	overrides: Partial<ComponentProps<typeof DataTable<Fruit>>> = {},
) {
	const onPaginationChange = vi.fn();
	const view = render(
		<DataTable
			title="Lista de frutas"
			columns={columns}
			data={FRUITS}
			rowCount={45}
			pagination={{ pageIndex: 1, pageSize: 20 }}
			onPaginationChange={onPaginationChange}
			getRowId={(fruit) => fruit.id}
			isPending={false}
			isUpdating={false}
			loadingLabel="Carregando frutas…"
			emptyMessage="Nenhuma fruta cadastrada."
			{...overrides}
		/>,
	);
	return { onPaginationChange, ...view };
}

describe("DataTable", () => {
	it("mostra o título, o cabeçalho de colunas e uma linha por registro", () => {
		renderTable();

		expect(
			screen.getByRole("heading", { level: 2, name: "Lista de frutas" }),
		).toBeInTheDocument();
		const table = screen.getByRole("table", { name: "Lista de frutas" });
		const headers = within(table).getAllByRole("columnheader");
		expect(headers.map((header) => header.textContent)).toEqual([
			"Nome",
			"Estoque",
		]);
		expect(headers[0]).toHaveAttribute("scope", "col");
		expect(
			within(table).getByRole("row", { name: "Manga 12 caixas" }),
		).toBeInTheDocument();
		// Uma linha de cabeçalho e duas de dados.
		expect(within(table).getAllByRole("row")).toHaveLength(3);
		expect(screen.getByRole("status")).toBeEmptyDOMElement();
	});

	it("renderiza a ação ao lado do título quando informada", () => {
		renderTable({ action: <Button>Cadastrar fruta</Button> });

		expect(
			screen.getByRole("button", { name: "Cadastrar fruta" }),
		).toBeInTheDocument();
	});

	it("pagina pelo total do servidor e avisa a página pedida", async () => {
		const user = userEvent.setup();
		const { onPaginationChange } = renderTable();

		const pagination = screen.getByRole("navigation", { name: "Paginação" });
		// 45 registros em páginas de 20: três páginas, mesmo com duas linhas na tela.
		expect(within(pagination).getByText("Página 2 de 3")).toBeInTheDocument();

		await user.click(
			within(pagination).getByRole("button", { name: "Próxima" }),
		);
		expect(onPaginationChange).toHaveBeenLastCalledWith({
			pageIndex: 2,
			pageSize: 20,
		});

		await user.click(
			within(pagination).getByRole("button", { name: "Anterior" }),
		);
		expect(onPaginationChange).toHaveBeenLastCalledWith({
			pageIndex: 0,
			pageSize: 20,
		});
	});

	it("desabilita Anterior na primeira página e Próxima na última", () => {
		const { rerender } = renderTable({
			pagination: { pageIndex: 0, pageSize: 20 },
		});

		expect(screen.getByRole("button", { name: "Anterior" })).toBeDisabled();
		expect(screen.getByRole("button", { name: "Próxima" })).toBeEnabled();

		rerender(
			<DataTable
				title="Lista de frutas"
				columns={columns}
				data={FRUITS}
				rowCount={45}
				pagination={{ pageIndex: 2, pageSize: 20 }}
				onPaginationChange={() => {}}
				getRowId={(fruit) => fruit.id}
				isPending={false}
				isUpdating={false}
				loadingLabel="Carregando frutas…"
				emptyMessage="Nenhuma fruta cadastrada."
			/>,
		);

		expect(screen.getByRole("button", { name: "Anterior" })).toBeEnabled();
		expect(screen.getByRole("button", { name: "Próxima" })).toBeDisabled();
	});

	it("enquanto carrega, mostra skeleton com as mesmas colunas e sem paginação", () => {
		const { container } = renderTable({
			data: undefined,
			rowCount: undefined,
			isPending: true,
		});

		expect(screen.getByRole("status")).toHaveTextContent("Carregando frutas…");
		expect(screen.getAllByRole("columnheader")).toHaveLength(2);
		// Cinco linhas de duas colunas.
		expect(container.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(
			10,
		);
		expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
		expect(screen.queryByText("Nenhuma fruta cadastrada.")).toBeNull();
	});

	it("sem registros, mostra a mensagem de vazio ocupando a linha inteira", () => {
		renderTable({ data: [], rowCount: 0 });

		const emptyCell = screen.getByRole("cell", {
			name: "Nenhuma fruta cadastrada.",
		});
		expect(emptyCell).toHaveAttribute("colspan", "2");
		expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
	});

	it("ao atualizar, mantém as linhas e anuncia a atualização", () => {
		renderTable({ isUpdating: true });

		expect(screen.getByRole("status")).toHaveTextContent(
			"Atualizando a lista…",
		);
		expect(screen.getByRole("row", { name: "Caju 3 caixas" })).toBeVisible();
		expect(screen.getByRole("table").closest("[aria-busy]")).toHaveAttribute(
			"aria-busy",
			"true",
		);
	});

	it("em erro, troca a tabela pela mensagem e mantém o título", async () => {
		const onRetry = vi.fn();
		const user = userEvent.setup();
		renderTable({
			data: undefined,
			error: { message: "Erro interno do servidor.", onRetry },
		});

		expect(screen.getByRole("alert")).toHaveTextContent(
			"Erro interno do servidor.",
		);
		expect(
			screen.getByRole("heading", { name: "Lista de frutas" }),
		).toBeInTheDocument();
		expect(screen.queryByRole("table")).not.toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Tentar novamente" }));
		expect(onRetry).toHaveBeenCalledTimes(1);
	});
});
