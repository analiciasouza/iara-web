import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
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
import CategoriesSection from "#/components/wellbeing/CategoriesSection";
import DeleteModuleDialog from "#/components/wellbeing/DeleteModuleDialog";
import ModuleForm from "#/components/wellbeing/ModuleForm";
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

// Conteúdo cuja categoria não veio na listagem de categorias.
const UNKNOWN_CATEGORY = "—";

type ModuleAction = "edit" | "delete";

// O formulário ocupa o cartão no lugar da lista; `module` ausente é cadastro.
type OpenForm = { module?: WellbeingModule } | null;

const columnHelper = createDataTableColumnHelper<WellbeingModule>();

/** Célula no formato do design: o nome da coluna em destaque antes do valor. */
function LabeledValue({ label, value }: { label: string; value: string }) {
	return (
		<>
			<span className="font-semibold">{label}:</span> {value}
		</>
	);
}

/** Miniatura 16:9 da capa; decorativa, já que o título está na mesma linha. */
function CoverThumbnail({ url }: { url: string | null }) {
	if (!url) {
		return <span className="text-sm text-muted-foreground">Sem capa</span>;
	}
	return (
		<img
			src={url}
			alt=""
			loading="lazy"
			className="aspect-video w-20 rounded-lg bg-background object-cover"
		/>
	);
}

function buildColumns(
	categoryNames: ReadonlyMap<string, string>,
	onAction: (type: ModuleAction, module: WellbeingModule) => void,
) {
	return columnHelper.columns([
		columnHelper.accessor("cover", {
			header: "Capa",
			cell: ({ getValue }) => <CoverThumbnail url={getValue()} />,
		}),
		columnHelper.accessor("title", {
			header: "Título",
			cell: ({ getValue }) => (
				<span className="font-semibold">{getValue()}</span>
			),
		}),
		columnHelper.accessor("category", {
			header: "Categoria",
			cell: ({ getValue }) => (
				<LabeledValue
					label="Categoria"
					value={categoryNames.get(getValue()) ?? UNKNOWN_CATEGORY}
				/>
			),
		}),
		columnHelper.accessor("is_published", {
			header: "Visibilidade",
			cell: ({ getValue }) => (
				<LabeledValue
					label="Visibilidade"
					value={modulePublicationLabel(getValue())}
				/>
			),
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
	// A coluna "Categoria" mostra o nome; a listagem de conteúdos só traz o id.
	const categories = useWellbeingCategories();
	const [openForm, setOpenForm] = useState<OpenForm>(null);
	const [moduleToDelete, setModuleToDelete] = useState<WellbeingModule | null>(
		null,
	);
	const [notice, setNotice] = useState<string | null>(null);

	const isFormOpen = openForm !== null;
	const cardContentRef = useRef<HTMLDivElement>(null);
	const wasFormOpen = useRef(isFormOpen);
	useEffect(() => {
		// A troca entre lista e formulário tira da tela o botão que tinha o foco:
		// ele vai para o conteúdo novo do cartão, em vez de se perder no <body>.
		if (wasFormOpen.current !== isFormOpen) {
			wasFormOpen.current = isFormOpen;
			cardContentRef.current?.focus();
		}
	}, [isFormOpen]);

	const showForm = (form: OpenForm) => {
		setNotice(null);
		setOpenForm(form);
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
					if (type === "edit") {
						setOpenForm({ module });
					} else {
						setModuleToDelete(module);
					}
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
				description="Cadastre e gerencie os conteúdos de bem-estar disponíveis para os professores."
			/>
			<ContentCard>
				<div
					ref={cardContentRef}
					tabIndex={-1}
					className="rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
				>
					{openForm ? (
						<ModuleForm
							module={openForm.module}
							onClose={() => setOpenForm(null)}
							onSuccess={(message) => {
								setNotice(message);
								setOpenForm(null);
							}}
						/>
					) : (
						<>
							<StatusNotice message={notice} />
							<DataTable
								title="Lista de conteúdo"
								action={
									<Button variant="outline" onClick={() => showForm({})}>
										<Plus aria-hidden="true" className="text-foreground" />
										Cadastrar conteúdo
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
								loadingLabel="Carregando conteúdos…"
								emptyMessage='Nenhum conteúdo cadastrado ainda. Use "Cadastrar conteúdo" para criar o primeiro.'
							/>
							{categoryList && (
								<div className="mt-12">
									<CategoriesSection categories={categoryList} />
								</div>
							)}
						</>
					)}
				</div>
			</ContentCard>

			{moduleToDelete && (
				<DeleteModuleDialog
					module={moduleToDelete}
					onClose={() => setModuleToDelete(null)}
					onSuccess={(message) => {
						setNotice(message);
						setModuleToDelete(null);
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
