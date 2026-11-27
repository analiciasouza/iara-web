import {
	createColumnHelper,
	functionalUpdate,
	type PaginationState,
	type RowData,
	rowPaginationFeature,
	type TableOptions,
	tableFeatures,
	useTable,
} from "@tanstack/react-table";
import { type ReactNode, useId } from "react";
import ErrorState from "#/components/ErrorState";
import { Button } from "#/components/ui/button";
import { Skeleton } from "#/components/ui/skeleton";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { cn } from "#/lib/utils";

// Só paginação: ordenação, filtro e seleção não existem na API do painel.
const dataTableFeatures = tableFeatures({ rowPaginationFeature });

type DataTableFeatures = typeof dataTableFeatures;

/** Helper de colunas já amarrado às features da `DataTable`. */
export function createDataTableColumnHelper<TData extends RowData>() {
	return createColumnHelper<DataTableFeatures, TData>();
}

// Referência estável: um array novo a cada render refaz os modelos da tabela.
const NO_ROWS: never[] = [];
const SKELETON_ROW_KEYS = ["row-1", "row-2", "row-3", "row-4", "row-5"];

type DataTableProps<TData extends RowData> = {
	title: string;
	/** Botão de cadastro à direita do título, quando a tela o tiver ali. */
	action?: ReactNode;
	columns: TableOptions<DataTableFeatures, TData>["columns"];
	/** Linhas da página atual (`results`); `undefined` enquanto não há resposta. */
	data: TData[] | undefined;
	/** Total de registros no servidor (`count`). */
	rowCount: number | undefined;
	pagination: PaginationState;
	/** Ausente, a tabela mostra tudo numa página só, sem a barra de paginação. */
	onPaginationChange?: (pagination: PaginationState) => void;
	getRowId: (row: TData) => string;
	isPending: boolean;
	/** Há dado na tela, mas uma nova busca está em andamento. */
	isUpdating: boolean;
	/** Erro da busca, já com a mensagem em pt-BR. */
	error?: { message: string; onRetry: () => void };
	loadingLabel: string;
	emptyMessage: string;
};

/** Tabela paginada pelo servidor, com os estados de carregando, vazio e erro. */
export default function DataTable<TData extends RowData>({
	title,
	action,
	columns,
	data,
	rowCount,
	pagination,
	onPaginationChange,
	getRowId,
	isPending,
	isUpdating,
	error,
	loadingLabel,
	emptyMessage,
}: DataTableProps<TData>) {
	const titleId = useId();
	const table = useTable({
		features: dataTableFeatures,
		columns,
		data: data ?? NO_ROWS,
		rowCount,
		getRowId,
		manualPagination: true,
		state: { pagination },
		onPaginationChange: (updater) =>
			onPaginationChange?.(functionalUpdate(updater, pagination)),
	});

	const rows = table.getRowModel().rows;
	const hasRows = !isPending && rows.length > 0;
	const updatingLabel = isUpdating ? "Atualizando a lista…" : "";

	return (
		<section aria-labelledby={titleId}>
			<div className="flex flex-wrap items-center justify-between gap-4 pb-4">
				<h2 id={titleId} className="text-lg font-normal text-foreground">
					{title}
				</h2>
				{action}
			</div>

			{error ? (
				<ErrorState message={error.message} onRetry={error.onRetry} />
			) : (
				<>
					<output className="sr-only">
						{isPending ? loadingLabel : updatingLabel}
					</output>
					{/* -mx-6 anula o padding do ContentCard (p-6): a faixa do cabeçalho vai de ponta a ponta do cartão. */}
					<div
						aria-busy={isPending || isUpdating}
						className={cn("-mx-6", isUpdating && "opacity-60")}
					>
						<Table aria-labelledby={titleId}>
							<TableHeader>
								{table.getHeaderGroups().map((headerGroup) => (
									<tr key={headerGroup.id}>
										{headerGroup.headers.map((header) => (
											<TableHead key={header.id}>
												<table.FlexRender header={header} />
											</TableHead>
										))}
									</tr>
								))}
							</TableHeader>
							<TableBody>
								{isPending &&
									SKELETON_ROW_KEYS.map((rowKey) => (
										<TableRow key={rowKey}>
											{table.getAllLeafColumns().map((column) => (
												<TableCell key={column.id}>
													<Skeleton className="h-5 w-full max-w-40" />
												</TableCell>
											))}
										</TableRow>
									))}
								{!isPending && rows.length === 0 && (
									<TableRow>
										<TableCell colSpan={table.getAllLeafColumns().length}>
											{emptyMessage}
										</TableCell>
									</TableRow>
								)}
								{hasRows &&
									rows.map((row) => (
										<TableRow key={row.id}>
											{row.getAllCells().map((cell) => (
												<TableCell key={cell.id}>
													<table.FlexRender cell={cell} />
												</TableCell>
											))}
										</TableRow>
									))}
							</TableBody>
						</Table>
					</div>

					{hasRows && onPaginationChange && (
						<nav
							aria-label="Paginação"
							className="flex flex-wrap items-center justify-end gap-4 pt-4"
						>
							<p className="text-sm text-foreground">
								Página {pagination.pageIndex + 1} de {table.getPageCount()}
							</p>
							<Button
								variant="outline"
								onClick={() => table.previousPage()}
								disabled={!table.getCanPreviousPage()}
							>
								Anterior
							</Button>
							<Button
								variant="outline"
								onClick={() => table.nextPage()}
								disabled={!table.getCanNextPage()}
							>
								Próxima
							</Button>
						</nav>
					)}
				</>
			)}
		</section>
	);
}
