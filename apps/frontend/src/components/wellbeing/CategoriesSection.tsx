import { Ban, Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import {
	CATEGORY_LIST_PAGE_SIZE,
	type WellbeingCategory,
} from "#/api/wellbeing";
import DataTable, { createDataTableColumnHelper } from "#/components/DataTable";
import StatusNotice from "#/components/StatusNotice";
import { Button } from "#/components/ui/button";
import CreateCategoryDialog from "./CreateCategoryDialog";
import { categoryStatusLabel } from "./category-status";
import DeactivateCategoryDialog from "./DeactivateCategoryDialog";
import DeleteCategoryDialog from "./DeleteCategoryDialog";
import EditCategoryDialog from "./EditCategoryDialog";

// Todas as categorias vêm numa página só (`useWellbeingCategories`).
const SINGLE_PAGE = { pageIndex: 0, pageSize: CATEGORY_LIST_PAGE_SIZE };

const columnHelper = createDataTableColumnHelper<WellbeingCategory>();

type CategoryAction = "edit" | "deactivate" | "delete";

// Só um diálogo aberto por vez; `null` é a tabela sem diálogo.
type OpenDialog =
	| { type: "create" }
	| { type: CategoryAction; category: WellbeingCategory }
	| null;

function buildColumns(
	onAction: (type: CategoryAction, category: WellbeingCategory) => void,
) {
	return columnHelper.columns([
		columnHelper.accessor("name", {
			header: "Nome",
			cell: ({ getValue }) => (
				<span className="font-semibold">{getValue()}</span>
			),
		}),
		columnHelper.accessor("is_active", {
			header: "Status",
			cell: ({ getValue }) => categoryStatusLabel(getValue()),
		}),
		columnHelper.display({
			id: "actions",
			header: "Ações",
			cell: ({ row: { original: category } }) => (
				<div className="flex items-center gap-1">
					<Button
						variant="ghost"
						size="icon"
						aria-label={`Editar ${category.name}`}
						onClick={() => onAction("edit", category)}
					>
						<Pencil aria-hidden="true" />
					</Button>
					{/* Inativa não tem o que desativar: a reativação é pela edição. */}
					{category.is_active && (
						<Button
							variant="ghost-destructive"
							size="icon"
							aria-label={`Desativar ${category.name}`}
							onClick={() => onAction("deactivate", category)}
						>
							<Ban aria-hidden="true" />
						</Button>
					)}
					{/* O backend decide se pode: recusa quando há conteúdo vinculado. */}
					<Button
						variant="ghost-destructive"
						size="icon"
						aria-label={`Excluir ${category.name}`}
						onClick={() => onAction("delete", category)}
					>
						<Trash2 aria-hidden="true" />
					</Button>
				</div>
			),
		}),
	]);
}

type CategoriesSectionProps = {
	/** Já carregadas pela tela: carregando e erro aparecem na lista de conteúdo. */
	categories: WellbeingCategory[];
};

/** Cadastro e exclusão das categorias que agrupam os conteúdos de bem-estar. */
export default function CategoriesSection({
	categories,
}: CategoriesSectionProps) {
	const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
	const [notice, setNotice] = useState<string | null>(null);

	const open = (dialog: OpenDialog) => {
		setNotice(null);
		setOpenDialog(dialog);
	};
	const close = () => setOpenDialog(null);
	const finish = (message: string) => {
		setNotice(message);
		setOpenDialog(null);
	};

	const columns = useMemo(
		() =>
			buildColumns((type, category) => {
				setNotice(null);
				setOpenDialog({ type, category });
			}),
		[],
	);

	return (
		<>
			<StatusNotice message={notice} />
			<DataTable
				title="Categorias"
				action={
					<Button variant="outline" onClick={() => open({ type: "create" })}>
						<Plus aria-hidden="true" className="text-foreground" />
						Cadastrar categoria
					</Button>
				}
				columns={columns}
				data={categories}
				rowCount={categories.length}
				pagination={SINGLE_PAGE}
				getRowId={(category) => category.id}
				isPending={false}
				isUpdating={false}
				loadingLabel="Carregando categorias…"
				emptyMessage='Nenhuma categoria cadastrada ainda. Use "Cadastrar categoria" para criar a primeira.'
			/>

			{openDialog?.type === "create" && (
				<CreateCategoryDialog onClose={close} onSuccess={finish} />
			)}
			{openDialog?.type === "edit" && (
				<EditCategoryDialog
					category={openDialog.category}
					onClose={close}
					onSuccess={finish}
				/>
			)}
			{openDialog?.type === "deactivate" && (
				<DeactivateCategoryDialog
					category={openDialog.category}
					onClose={close}
					onSuccess={finish}
				/>
			)}
			{openDialog?.type === "delete" && (
				<DeleteCategoryDialog
					category={openDialog.category}
					onClose={close}
					onSuccess={finish}
				/>
			)}
		</>
	);
}
