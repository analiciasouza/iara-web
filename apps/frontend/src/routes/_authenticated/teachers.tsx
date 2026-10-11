import { createFileRoute } from "@tanstack/react-router";
import { Building2, Pencil, Trash2, UserPlus } from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";
import { getErrorMessage } from "#/api/errors";
import { type Teacher, useTeachers } from "#/api/teachers";
import ContentCard from "#/components/ContentCard";
import DataTable, { createDataTableColumnHelper } from "#/components/DataTable";
import PageHeader from "#/components/PageHeader";
import StatusNotice from "#/components/StatusNotice";
import CreateTeacherDialog from "#/components/teachers/CreateTeacherDialog";
import DeactivateTeacherDialog from "#/components/teachers/DeactivateTeacherDialog";
import EditTeacherDialog from "#/components/teachers/EditTeacherDialog";
import LinkInstitutionDialog from "#/components/teachers/LinkInstitutionDialog";
import { teacherStatusLabel } from "#/components/teachers/teacher-status";
import { Button } from "#/components/ui/button";
import { formatDate } from "#/lib/format";

const teachersSearchSchema = z.object({
	// Página na URL: sobrevive a recarregar e ao botão de voltar. Valor inválido
	// cai na primeira página em vez de quebrar a tela.
	page: z.number().int().min(1).optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/teachers")({
	validateSearch: teachersSearchSchema,
	component: TeachersPage,
});

// Mesmo tamanho de página padrão do backend.
const PAGE_SIZE = 20;

type TeacherAction = "edit" | "deactivate" | "link";

type OpenDialog =
	| { type: "create" }
	| { type: TeacherAction; teacher: Teacher }
	| null;

const columnHelper = createDataTableColumnHelper<Teacher>();

function buildColumns(
	onAction: (type: TeacherAction, teacher: Teacher) => void,
) {
	return columnHelper.columns([
		columnHelper.accessor("name", { header: "Nome" }),
		columnHelper.accessor("email", { header: "E-mail" }),
		columnHelper.accessor("is_active", {
			header: "Status",
			cell: ({ getValue }) => teacherStatusLabel(getValue()),
		}),
		columnHelper.accessor("created_at", {
			header: "Criado em",
			cell: ({ getValue }) => formatDate(getValue()),
		}),
		columnHelper.display({
			id: "actions",
			header: "Ações",
			cell: ({ row: { original: teacher } }) => (
				<div className="flex items-center gap-1">
					<Button
						variant="ghost"
						size="icon"
						aria-label={`Editar ${teacher.name}`}
						onClick={() => onAction("edit", teacher)}
					>
						<Pencil aria-hidden="true" />
					</Button>
					<Button
						variant="ghost"
						size="icon"
						aria-label={`Vincular ${teacher.name} a uma instituição`}
						onClick={() => onAction("link", teacher)}
					>
						<Building2 aria-hidden="true" />
					</Button>
					{/* Inativo não tem o que desativar: a reativação é pela edição. */}
					{teacher.is_active && (
						<Button
							variant="ghost-destructive"
							size="icon"
							aria-label={`Desativar ${teacher.name}`}
							onClick={() => onAction("deactivate", teacher)}
						>
							<Trash2 aria-hidden="true" />
						</Button>
					)}
				</div>
			),
		}),
	]);
}

function TeachersPage() {
	const { page = 1 } = Route.useSearch();
	const navigate = Route.useNavigate();
	const teachers = useTeachers({ page, pageSize: PAGE_SIZE });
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

	const columns = useMemo(
		() =>
			buildColumns((type, teacher) => {
				setNotice(null);
				setOpenDialog({ type, teacher });
			}),
		[],
	);

	return (
		<>
			<PageHeader
				title="Professores"
				description="Cadastre e gerencie as contas dos professores."
				action={
					<Button
						variant="outline"
						onClick={() => showDialog({ type: "create" })}
					>
						<UserPlus aria-hidden="true" />
						Cadastrar professor
					</Button>
				}
			/>
			<ContentCard>
				<StatusNotice message={notice} />
				<DataTable
					title="Lista de professores"
					columns={columns}
					data={teachers.data?.results}
					rowCount={teachers.data?.count}
					pagination={{ pageIndex: page - 1, pageSize: PAGE_SIZE }}
					onPaginationChange={({ pageIndex }) =>
						void navigate({
							// A primeira página não precisa aparecer na URL.
							search: { page: pageIndex === 0 ? undefined : pageIndex + 1 },
						})
					}
					getRowId={(teacher) => teacher.id}
					isPending={teachers.isPending}
					isUpdating={teachers.isFetching && !teachers.isPending}
					error={
						teachers.isError
							? {
									message: getErrorMessage(teachers.error),
									onRetry: () => void teachers.refetch(),
								}
							: undefined
					}
					loadingLabel="Carregando professores…"
					emptyMessage='Nenhum professor cadastrado ainda. Use "Cadastrar professor" para criar a primeira conta.'
				/>
			</ContentCard>

			{openDialog?.type === "create" && (
				<CreateTeacherDialog onClose={closeDialog} onSuccess={finishDialog} />
			)}
			{openDialog?.type === "edit" && (
				<EditTeacherDialog
					teacher={openDialog.teacher}
					onClose={closeDialog}
					onSuccess={finishDialog}
				/>
			)}
			{openDialog?.type === "deactivate" && (
				<DeactivateTeacherDialog
					teacher={openDialog.teacher}
					onClose={closeDialog}
					onSuccess={finishDialog}
				/>
			)}
			{openDialog?.type === "link" && (
				<LinkInstitutionDialog
					teacher={openDialog.teacher}
					onClose={closeDialog}
					onSuccess={finishDialog}
				/>
			)}
		</>
	);
}
