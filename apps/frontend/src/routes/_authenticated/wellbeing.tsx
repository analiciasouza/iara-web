import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";
import { getErrorMessage } from "#/api/errors";
import {
	useWellbeingCategories,
	useWellbeingModules,
	type WellbeingModule,
} from "#/api/wellbeing";
import ContentCard from "#/components/ContentCard";
import DataTable, { createDataTableColumnHelper } from "#/components/DataTable";
import PageHeader from "#/components/PageHeader";
import StatusNotice from "#/components/StatusNotice";
import { Button } from "#/components/ui/button";
import DeleteModuleDialog from "#/components/wellbeing/DeleteModuleDialog";
import ModuleDialog from "#/components/wellbeing/ModuleDialog";
import { modulePublicationLabel } from "#/components/wellbeing/module-labels";

const wellbeingSearchSchema = z.object({
	// Página na URL: sobrevive a recarregar e ao botão de voltar. Valor inválido
	// cai na primeira página em vez de quebrar a tela.
	page: z.number().int().min(1).optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/wellbeing")({
	validateSearch: wellbeingSearchSchema,
	component: WellbeingPage,
});

// Mesmo tamanho de página padrão do backend.
const PAGE_SIZE = 20;

// Módulo cuja categoria não veio na listagem de categorias.
const UNKNOWN_CATEGORY = "—";

type ModuleAction = "edit" | "delete";

type OpenDialog =
	| { type: "create" }
	| { type: ModuleAction; module: WellbeingModule }
	| null;

const columnHelper = createDataTableColumnHelper<WellbeingModule>();

function buildColumns(
	categoryNames: ReadonlyMap<string, string>,
	onAction: (type: ModuleAction, module: WellbeingModule) => void,
) {
	return columnHelper.columns([
		columnHelper.accessor("title", { header: "Título" }),
		columnHelper.accessor("category", {
			header: "Categoria",
			cell: ({ getValue }) => categoryNames.get(getValue()) ?? UNKNOWN_CATEGORY,
		}),
		columnHelper.accessor("is_published", {
			header: "Publicação",
			cell: ({ getValue }) => modulePublicationLabel(getValue()),
		}),
		columnHelper.display({
			id: "actions",
			header: "Ações",
			cell: ({ row: { original: module } }) => (
				<div className="flex items-center gap-1">
					<Button
						variant="ghost"
						size="icon"
						aria-label={`Editar ${module.title}`}
						onClick={() => onAction("edit", module)}
					>
						<Pencil aria-hidden="true" />
					</Button>
					<Button
						variant="ghost-destructive"
						size="icon"
						aria-label={`Excluir ${module.title}`}
						onClick={() => onAction("delete", module)}
					>
						<Trash2 aria-hidden="true" />
					</Button>
				</div>
			),
		}),
	]);
}

function WellbeingPage() {
	const { page = 1 } = Route.useSearch();
	const navigate = Route.useNavigate();
	const modules = useWellbeingModules({ page, pageSize: PAGE_SIZE });
	// A coluna "Categoria" mostra o nome; a listagem de módulos só traz o id.
	const categories = useWellbeingCategories();
	const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
	const [notice, setNotice] = useState<string | null>(null);

	const showDialog = (dialog: OpenDialog) => {
		setNotice(null);
		setOpenDialog(dialog);
	};
	const closeDialog = () => setOpenDialog(null);
	const finishDialog = (message: string) => {
		setNotice(message);
		setOpenDialog(null);
	};
	const goToPage = (nextPage: number) =>
		void navigate({
			// A primeira página não precisa aparecer na URL.
			search: { page: nextPage === 1 ? undefined : nextPage },
		});

	const categoryList = categories.data?.results;
	const columns = useMemo(
		() =>
			buildColumns(
				new Map(categoryList?.map(({ id, name }) => [id, name])),
				(type, module) => {
					setNotice(null);
					setOpenDialog({ type, module });
				},
			),
		[categoryList],
	);

	const failedQuery = [modules, categories].find((query) => query.isError);
	const rowsOnPage = modules.data?.results.length;

	return (
		<>
			<PageHeader
				title="Bem-estar"
				description="Cadastre e gerencie os módulos de bem-estar disponíveis para os professores."
			/>
			<ContentCard>
				<StatusNotice message={notice} />
				<DataTable
					title="Lista de módulos"
					action={
						<Button
							variant="outline"
							onClick={() => showDialog({ type: "create" })}
						>
							<Plus aria-hidden="true" />
							Cadastrar módulo
						</Button>
					}
					columns={columns}
					data={modules.data?.results}
					rowCount={modules.data?.count}
					pagination={{ pageIndex: page - 1, pageSize: PAGE_SIZE }}
					onPaginationChange={({ pageIndex }) => goToPage(pageIndex + 1)}
					getRowId={(module) => module.id}
					isPending={modules.isPending || categories.isPending}
					isUpdating={modules.isFetching && !modules.isPending}
					error={
						failedQuery
							? {
									message: getErrorMessage(failedQuery.error),
									onRetry: () => void failedQuery.refetch(),
								}
							: undefined
					}
					loadingLabel="Carregando módulos…"
					emptyMessage='Nenhum módulo cadastrado ainda. Use "Cadastrar módulo" para criar o primeiro.'
				/>
			</ContentCard>

			{openDialog?.type === "create" && (
				<ModuleDialog onClose={closeDialog} onSuccess={finishDialog} />
			)}
			{openDialog?.type === "edit" && (
				<ModuleDialog
					module={openDialog.module}
					onClose={closeDialog}
					onSuccess={finishDialog}
				/>
			)}
			{openDialog?.type === "delete" && (
				<DeleteModuleDialog
					module={openDialog.module}
					onClose={closeDialog}
					onSuccess={(message) => {
						finishDialog(message);
						// A página que ficou sem linhas deixou de existir no backend.
						if (rowsOnPage === 1 && page > 1) {
							goToPage(page - 1);
						}
					}}
				/>
			)}
		</>
	);
}
