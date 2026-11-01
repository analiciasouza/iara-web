import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { z } from "zod";
import {
	type AIProvider,
	useActivateAIProvider,
	useAIProviders,
} from "#/api/ai-providers";
import { getErrorMessage } from "#/api/errors";
import {
	ActiveProviderCard,
	ActiveProviderCardSkeleton,
} from "#/components/ai-providers/ActiveProviderCard";
import AIModelImpactWarning from "#/components/ai-providers/AIModelImpactWarning";
import AIProviderDialog from "#/components/ai-providers/AIProviderDialog";
import ApiKeyMask from "#/components/ai-providers/ApiKeyMask";
import DeleteAIProviderDialog from "#/components/ai-providers/DeleteAIProviderDialog";
import { PROVIDER_TYPE_LABELS } from "#/components/ai-providers/provider-labels";
import ContentCard from "#/components/ContentCard";
import DataTable, { createDataTableColumnHelper } from "#/components/DataTable";
import ErrorState from "#/components/ErrorState";
import PageHeader from "#/components/PageHeader";
import StatusNotice from "#/components/StatusNotice";
import { Button } from "#/components/ui/button";

const settingsSearchSchema = z.object({
	// Página na URL: sobrevive a recarregar e ao botão de voltar. Valor inválido
	// cai na primeira página em vez de quebrar a tela.
	page: z.number().int().min(1).optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/settings")({
	validateSearch: settingsSearchSchema,
	component: SettingsPage,
});

// Mesmo tamanho de página padrão do backend.
const PAGE_SIZE = 20;

type OpenDialog =
	| { type: "create" }
	| { type: "edit" | "delete"; provider: AIProvider }
	| null;

type RowActions = {
	onActivate: (provider: AIProvider) => void;
	onEdit: (provider: AIProvider) => void;
	onDelete: (provider: AIProvider) => void;
	/** `id` do provedor sendo ativado, enquanto a ativação está em andamento. */
	activatingId: string | undefined;
};

const columnHelper = createDataTableColumnHelper<AIProvider>();

function buildColumns({
	onActivate,
	onEdit,
	onDelete,
	activatingId,
}: RowActions) {
	return columnHelper.columns([
		columnHelper.accessor("name", { header: "Nome" }),
		columnHelper.accessor("provider_type", {
			header: "Tipo",
			cell: ({ getValue }) => PROVIDER_TYPE_LABELS[getValue()],
		}),
		columnHelper.accessor("model", { header: "Modelo" }),
		columnHelper.accessor("api_key_last4", {
			header: "Chave",
			cell: ({ getValue }) => <ApiKeyMask last4={getValue()} />,
		}),
		columnHelper.accessor("is_active", {
			header: "Status",
			cell: ({ getValue }) => (getValue() ? "Em uso" : "Inativo"),
		}),
		columnHelper.display({
			id: "actions",
			header: "Ações",
			cell: ({ row: { original: provider } }) => (
				<div className="flex items-center gap-1">
					{/* O ativo não tem o que ativar, e o backend recusa excluí-lo. */}
					{!provider.is_active && (
						<Button
							disabled={activatingId !== undefined}
							aria-label={`${activatingId === provider.id ? "Ativando" : "Ativar"} ${provider.name}`}
							onClick={() => onActivate(provider)}
						>
							{activatingId === provider.id ? "Ativando…" : "Ativar"}
						</Button>
					)}
					<Button
						variant="ghost"
						size="icon"
						aria-label={`Editar ${provider.name}`}
						onClick={() => onEdit(provider)}
					>
						<Pencil aria-hidden="true" />
					</Button>
					{!provider.is_active && (
						<Button
							variant="ghost-destructive"
							size="icon"
							aria-label={`Excluir ${provider.name}`}
							onClick={() => onDelete(provider)}
						>
							<Trash2 aria-hidden="true" />
						</Button>
					)}
				</div>
			),
		}),
	]);
}

/** Tela "Configurações": seção "Modelo de IA", com o provedor em uso e os cadastrados. */
function SettingsPage() {
	const { page = 1 } = Route.useSearch();
	const navigate = Route.useNavigate();
	// O backend devolve o ativo primeiro: a primeira página basta para o cartão.
	const firstPage = useAIProviders({ page: 1, pageSize: PAGE_SIZE });
	const currentPage = useAIProviders({ page, pageSize: PAGE_SIZE });
	const activateProvider = useActivateAIProvider();
	const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
	const [notice, setNotice] = useState<string | null>(null);

	const showDialog = (dialog: OpenDialog) => {
		setNotice(null);
		activateProvider.reset();
		setOpenDialog(dialog);
	};
	const closeDialog = () => setOpenDialog(null);
	const finishDialog = (message: string) => {
		setNotice(message);
		setOpenDialog(null);
	};

	const { mutate: activate, reset: resetActivation } = activateProvider;
	const activatingId = activateProvider.isPending
		? activateProvider.variables
		: undefined;
	const columns = useMemo(
		() =>
			buildColumns({
				onActivate: (provider) => {
					setNotice(null);
					activate(provider.id, {
						onSuccess: (active) =>
							setNotice(`${active.name} agora é o modelo em uso.`),
					});
				},
				onEdit: (provider) => {
					setNotice(null);
					resetActivation();
					setOpenDialog({ type: "edit", provider });
				},
				onDelete: (provider) => {
					setNotice(null);
					resetActivation();
					setOpenDialog({ type: "delete", provider });
				},
				activatingId,
			}),
		[activate, resetActivation, activatingId],
	);

	return (
		<>
			<PageHeader
				title="Configurações"
				description="Ajustes que valem para todo o sistema."
				action={
					<Button
						variant="outline"
						onClick={() => showDialog({ type: "create" })}
					>
						<Plus aria-hidden="true" />
						Adicionar modelo
					</Button>
				}
			/>
			<ContentCard>
				<div className="grid gap-6">
					<div className="grid gap-1">
						<h2 className="text-2xl font-normal text-foreground">
							Modelo de IA
						</h2>
						<p className="text-sm text-muted-foreground">
							Modelo usado na geração de planos de aula. A troca vale na próxima
							geração.
						</p>
					</div>
					<AIModelImpactWarning />
					<StatusNotice message={notice} />
					{activateProvider.isError && (
						<p
							role="alert"
							className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
						>
							{getErrorMessage(activateProvider.error)}
						</p>
					)}

					{firstPage.isPending ? (
						<>
							<output className="sr-only">Carregando modelos de IA…</output>
							<ActiveProviderCardSkeleton />
						</>
					) : firstPage.isError ? (
						<ErrorState
							message={getErrorMessage(firstPage.error)}
							onRetry={() => void firstPage.refetch()}
						/>
					) : firstPage.data.count === 0 ? (
						<p className="text-base text-foreground">
							Nenhum modelo de IA configurado. Sem um modelo em uso, a geração
							usa a configuração do servidor, se houver. Use "Adicionar modelo"
							para cadastrar o primeiro.
						</p>
					) : (
						<>
							<ActiveProviderCard
								provider={firstPage.data.results.find((item) => item.is_active)}
								onEdit={(provider) => showDialog({ type: "edit", provider })}
							/>
							<DataTable
								title="Modelos cadastrados"
								columns={columns}
								data={currentPage.data?.results}
								rowCount={currentPage.data?.count}
								pagination={{ pageIndex: page - 1, pageSize: PAGE_SIZE }}
								onPaginationChange={({ pageIndex }) =>
									void navigate({
										// A primeira página não precisa aparecer na URL.
										search: {
											page: pageIndex === 0 ? undefined : pageIndex + 1,
										},
									})
								}
								getRowId={(provider) => provider.id}
								isPending={currentPage.isPending}
								isUpdating={currentPage.isFetching && !currentPage.isPending}
								error={
									currentPage.isError
										? {
												message: getErrorMessage(currentPage.error),
												onRetry: () => void currentPage.refetch(),
											}
										: undefined
								}
								loadingLabel="Carregando modelos de IA…"
								emptyMessage="Nenhum modelo nesta página."
							/>
						</>
					)}
				</div>
			</ContentCard>

			{(openDialog?.type === "create" || openDialog?.type === "edit") && (
				<AIProviderDialog
					provider={
						openDialog.type === "edit" ? openDialog.provider : undefined
					}
					onClose={closeDialog}
					onNotice={setNotice}
					onSuccess={finishDialog}
				/>
			)}
			{openDialog?.type === "delete" && (
				<DeleteAIProviderDialog
					provider={openDialog.provider}
					onClose={closeDialog}
					onSuccess={finishDialog}
				/>
			)}
		</>
	);
}
