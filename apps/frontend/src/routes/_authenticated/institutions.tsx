import { createFileRoute } from "@tanstack/react-router";
import { Ban, Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";
import { getErrorMessage } from "#/api/errors";
import { type Institution, useInstitutionList } from "#/api/institutions";
import ContentCard from "#/components/ContentCard";
import DataTable, { createDataTableColumnHelper } from "#/components/DataTable";
import CreateInstitutionDialog from "#/components/institutions/CreateInstitutionDialog";
import DeactivateInstitutionDialog from "#/components/institutions/DeactivateInstitutionDialog";
import DeleteInstitutionDialog from "#/components/institutions/DeleteInstitutionDialog";
import EditInstitutionDialog from "#/components/institutions/EditInstitutionDialog";
import { institutionStatusLabel } from "#/components/institutions/institution-status";
import PageHeader from "#/components/PageHeader";
import StatusNotice from "#/components/StatusNotice";
import { Button } from "#/components/ui/button";
import { formatDate } from "#/lib/format";

const institutionsSearchSchema = z.object({
	// Página na URL: sobrevive a recarregar e ao botão de voltar. Valor inválido
	// cai na primeira página em vez de quebrar a tela.
	page: z.number().int().min(1).optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/institutions")({
	validateSearch: institutionsSearchSchema,
	component: InstitutionsPage,
});

// Mesmo tamanho de página padrão do backend.
const PAGE_SIZE = 20;

const columnHelper = createDataTableColumnHelper<Institution>();

type InstitutionAction = "edit" | "deactivate" | "delete";

type OpenDialog =
	| { type: "create" }
	| { type: InstitutionAction; institution: Institution }
	| null;

function buildColumns(
	onAction: (type: InstitutionAction, institution: Institution) => void,
) {
	return columnHelper.columns([
		columnHelper.accessor("name", { header: "Nome" }),
		columnHelper.accessor("is_active", {
			header: "Status",
			cell: ({ getValue }) => institutionStatusLabel(getValue()),
		}),
		columnHelper.accessor("created_at", {
			header: "Criada em",
			cell: ({ getValue }) => formatDate(getValue()),
		}),
		columnHelper.display({
			id: "actions",
			header: "Ações",
			cell: ({ row: { original: institution } }) => (
				<div className="flex items-center gap-1">
					<Button
						variant="ghost"
						size="icon"
						aria-label={`Editar ${institution.name}`}
						onClick={() => onAction("edit", institution)}
					>
						<Pencil aria-hidden="true" />
					</Button>
					{/* Inativa não tem o que desativar: a reativação é pela edição. */}
					{institution.is_active && (
						<Button
							variant="ghost-destructive"
							size="icon"
							aria-label={`Desativar ${institution.name}`}
							onClick={() => onAction("deactivate", institution)}
						>
							<Ban aria-hidden="true" />
						</Button>
					)}
					{/* O backend decide se pode: recusa quando há professor vinculado. */}
					<Button
						variant="ghost-destructive"
						size="icon"
						aria-label={`Excluir ${institution.name}`}
						onClick={() => onAction("delete", institution)}
					>
						<Trash2 aria-hidden="true" />
					</Button>
				</div>
			),
		}),
	]);
}

function InstitutionsPage() {
	const { page = 1 } = Route.useSearch();
	const navigate = Route.useNavigate();
	const institutions = useInstitutionList({ page, pageSize: PAGE_SIZE });
	const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
	const [notice, setNotice] = useState<string | null>(null);

	const closeDialog = () => setOpenDialog(null);
	const finishDialog = (message: string) => {
		setNotice(message);
		setOpenDialog(null);
	};

	const columns = useMemo(
		() =>
			buildColumns((type, institution) => {
				setNotice(null);
				setOpenDialog({ type, institution });
			}),
		[],
	);

	return (
		<>
			<PageHeader
				title="Instituições"
				description="Cadastre as escolas e redes de ensino dos professores."
				action={
					<Button
						variant="outline"
						onClick={() => {
							setNotice(null);
							setOpenDialog({ type: "create" });
						}}
					>
						<Plus aria-hidden="true" />
						Cadastrar instituição
					</Button>
				}
			/>
			<ContentCard>
				<StatusNotice message={notice} />
				<DataTable
					title="Lista de instituições"
					columns={columns}
					data={institutions.data?.results}
					rowCount={institutions.data?.count}
					pagination={{ pageIndex: page - 1, pageSize: PAGE_SIZE }}
					onPaginationChange={({ pageIndex }) =>
						void navigate({
							// A primeira página não precisa aparecer na URL.
							search: { page: pageIndex === 0 ? undefined : pageIndex + 1 },
						})
					}
					getRowId={(institution) => institution.id}
					isPending={institutions.isPending}
					isUpdating={institutions.isFetching && !institutions.isPending}
					error={
						institutions.isError
							? {
									message: getErrorMessage(institutions.error),
									onRetry: () => void institutions.refetch(),
								}
							: undefined
					}
					loadingLabel="Carregando instituições…"
					emptyMessage='Nenhuma instituição cadastrada ainda. Use "Cadastrar instituição" para criar a primeira.'
				/>
			</ContentCard>

			{openDialog?.type === "create" && (
				<CreateInstitutionDialog
					onClose={closeDialog}
					onSuccess={finishDialog}
				/>
			)}
			{openDialog?.type === "edit" && (
				<EditInstitutionDialog
					institution={openDialog.institution}
					onClose={closeDialog}
					onSuccess={finishDialog}
				/>
			)}
			{openDialog?.type === "deactivate" && (
				<DeactivateInstitutionDialog
					institution={openDialog.institution}
					onClose={closeDialog}
					onSuccess={finishDialog}
				/>
			)}
			{openDialog?.type === "delete" && (
				<DeleteInstitutionDialog
					institution={openDialog.institution}
					onClose={closeDialog}
					onSuccess={finishDialog}
				/>
			)}
		</>
	);
}
