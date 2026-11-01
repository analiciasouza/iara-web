import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown } from "lucide-react";
import { type ReactNode, useEffect, useId, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { getErrorMessage } from "#/api/errors";
import {
	useCreateWellbeingModule,
	useUpdateWellbeingModule,
	useWellbeingCategories,
	type WellbeingCategory,
	type WellbeingModule,
} from "#/api/wellbeing";
import ErrorState from "#/components/ErrorState";
import FormActions from "#/components/FormActions";
import StatusNotice from "#/components/StatusNotice";
import { Button } from "#/components/ui/button";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "#/components/ui/collapsible";
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
	FormRootMessage,
} from "#/components/ui/form";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { RadioGroup, RadioGroupItem } from "#/components/ui/radio-group";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { Skeleton } from "#/components/ui/skeleton";
import { Textarea } from "#/components/ui/textarea";
import { applyApiErrorToForm } from "#/lib/form-errors";
import ModuleCoverSection from "./ModuleCoverSection";
import ModuleMediaSection from "./ModuleMediaSection";
import { MODULE_PUBLICATION_LABELS } from "./module-labels";

type ModuleFormProps = {
	/** Conteúdo em edição; ausente no cadastro. */
	module?: WellbeingModule;
	/** Volta para a lista sem salvar. */
	onClose: () => void;
	/** Edição salva: recebe a confirmação em pt-BR para a lista exibir. */
	onSuccess: (message: string) => void;
};

/**
 * Cadastro e edição de conteúdo (`POST /wellbeing/modules/` e `PATCH .../{id}/`),
 * no cartão da página, no lugar da lista. O envio de anexo exige o conteúdo
 * salvo: depois de cadastrar, o formulário segue aberto, já em modo de edição,
 * com a área de anexos. Montar só enquanto aberto.
 */
export default function ModuleForm({
	module,
	onClose,
	onSuccess,
}: ModuleFormProps) {
	const categories = useWellbeingCategories();
	const createModule = useCreateWellbeingModule();
	const updateModule = useUpdateWellbeingModule();
	// Envio de capa ou de anexo em andamento: o rodapé trava até terminar.
	const [isCoverBusy, setIsCoverBusy] = useState(false);
	const [isMediaBusy, setIsMediaBusy] = useState(false);
	// No cadastro, o id só existe depois do primeiro "Salvar".
	const [moduleId, setModuleId] = useState(module?.id ?? null);
	// O link salvo exibido no formulário; no cadastro, só existe depois de salvar.
	const [savedModule, setSavedModule] = useState(module);
	const [notice, setNotice] = useState<string | null>(null);
	const titleId = useId();
	const formId = useId();

	const isSaving = createModule.isPending || updateModule.isPending;
	const options = categories.data?.results;
	const hasCategories = options !== undefined && options.length > 0;

	const save = async (values: ModuleValues) => {
		setNotice(null);
		if (moduleId) {
			await updateModule.mutateAsync({ id: moduleId, changes: values });
			onSuccess(`Conteúdo ${values.title} atualizado.`);
			return;
		}
		const created = await createModule.mutateAsync(values);
		setModuleId(created.id);
		setSavedModule(created);
		setNotice(
			`Conteúdo ${values.title} cadastrado. Agora você pode adicionar a capa e os anexos.`,
		);
	};

	return (
		<section aria-labelledby={titleId}>
			{/* min-h-11: o título fica na mesma altura do título da lista, que divide a linha com um botão. */}
			<div className="flex min-h-11 items-center pb-6">
				<h2 id={titleId} className="text-2xl font-normal text-foreground">
					{moduleId ? "Editar conteúdo" : "Cadastro de conteúdo"}
				</h2>
			</div>

			{hasCategories ? (
				<>
					<StatusNotice message={notice} />
					<div className="grid gap-6">
						<ModuleFields
							formId={formId}
							module={module}
							categories={options}
							isEditing={moduleId !== null}
							savedModule={savedModule}
							onSave={save}
						/>
						{moduleId ? (
							<>
								<ModuleCoverSection
									moduleId={moduleId}
									onBusyChange={setIsCoverBusy}
									onNotice={setNotice}
								/>
								<ModuleMediaSection
									moduleId={moduleId}
									onBusyChange={setIsMediaBusy}
									onNotice={setNotice}
								/>
							</>
						) : (
							// O upload exige o id do conteúdo; sem este aviso o cadastro parece não ter capa nem anexos.
							<p className="text-sm text-muted-foreground">
								Salve o conteúdo para adicionar a capa e os anexos.
							</p>
						)}
						<FormActions
							variant="page"
							formId={formId}
							submitLabel="Salvar"
							// Durante o envio de capa ou anexo o rodapé trava, mas nada está sendo salvo.
							pendingLabel={isSaving ? "Salvando…" : "Salvar"}
							isPending={isSaving || isCoverBusy || isMediaBusy}
							onCancel={onClose}
						/>
					</div>
				</>
			) : (
				<div className="grid justify-items-start gap-6">
					{categories.isPending && (
						<div className="grid w-full gap-2">
							<output className="sr-only">Carregando categorias…</output>
							<Skeleton className="h-5 w-32" />
							<Skeleton className="h-12 w-full" />
						</div>
					)}
					{categories.isError && (
						<ErrorState
							message={getErrorMessage(categories.error)}
							onRetry={() => void categories.refetch()}
						/>
					)}
					{options?.length === 0 && (
						<p className="text-base text-foreground">
							Nenhuma categoria de bem-estar cadastrada. O conteúdo precisa de
							uma categoria para ser salvo.
						</p>
					)}
					{/* Sem formulário não há rodapé: este é o caminho de volta. */}
					<Button variant="outline" onClick={onClose}>
						Voltar para a lista
					</Button>
				</div>
			)}
		</section>
	);
}

const INTEGER_MESSAGE = "Informe um número inteiro.";
const LINK_FIELDS = ["link_url", "link_title"];

// A regra entre os dois campos só roda quando cada um, sozinho, é válido:
// assim aparece junto dos erros dos outros campos, sem sobrepor o erro de https.
const whenLinkFieldsAreValid = ({
	issues,
}: {
	issues: readonly { path?: readonly PropertyKey[] }[];
}) => !issues.some((issue) => LINK_FIELDS.includes(String(issue.path?.[0])));

// Só o óbvio é validado no cliente, espelhando os limites do backend; a
// validação que vale é a dele.
const moduleSchema = z
	.object({
		title: z
			.string()
			.trim()
			.min(1, { error: "Informe o título." })
			.max(200, { error: "O título deve ter no máximo 200 caracteres." }),
		summary: z.string().max(500, {
			error: "O resumo deve ter no máximo 500 caracteres.",
		}),
		body: z.string(),
		link_title: z.string().trim().max(200, {
			error: "O título do link deve ter no máximo 200 caracteres.",
		}),
		// O host público só o backend confere (`validate_external_link`).
		link_url: z
			.string()
			.trim()
			.max(500, { error: "O link deve ter no máximo 500 caracteres." })
			.refine((url) => url === "" || /^https:\/\//i.test(url), {
				error: "O link deve começar com https://.",
			}),
		category: z.string().min(1, { error: "Selecione uma categoria." }),
		is_published: z.boolean(),
		position: z
			.number({ error: INTEGER_MESSAGE })
			.int({ error: INTEGER_MESSAGE })
			.min(0, { error: "A posição não pode ser negativa." }),
	})
	.refine((values) => values.link_url === "" || values.link_title !== "", {
		path: ["link_title"],
		error: "Informe o título do link.",
		when: whenLinkFieldsAreValid,
	})
	.refine((values) => values.link_url !== "" || values.link_title === "", {
		path: ["link_title"],
		error: "O título só pode ser preenchido junto com o link.",
		when: whenLinkFieldsAreValid,
	});

type ModuleValues = z.infer<typeof moduleSchema>;

const MODULE_FIELDS = [
	"title",
	"summary",
	"body",
	"link_title",
	"link_url",
	"category",
	"is_published",
	"position",
] as const;

// O Select do Radix só trabalha com string; o formulário guarda o booleano da API.
const PUBLISHED_OPTION = "published";
const DRAFT_OPTION = "draft";

type ModuleFieldsProps = {
	/** Liga o botão "Salvar", que fica no rodapé do cartão, a este formulário. */
	formId: string;
	module?: WellbeingModule;
	categories: WellbeingCategory[];
	/** O select "Visibilidade" é cinza no cadastro e verde na edição, como no design. */
	isEditing: boolean;
	/** Última versão salva do conteúdo: dela vem o link exibido como "Link salvo". */
	savedModule?: WellbeingModule;
	/** Rejeita com o erro do backend, que o formulário leva aos campos. */
	onSave: (values: ModuleValues) => Promise<void>;
};

function ModuleFields({
	formId,
	module,
	categories,
	isEditing,
	savedModule,
	onSave,
}: ModuleFieldsProps) {
	const categoryLabelId = useId();
	const linkHintId = useId();
	const visibilityVariant = isEditing ? "filled-primary" : "filled-secondary";
	const form = useForm<ModuleValues>({
		resolver: zodResolver(moduleSchema),
		defaultValues: {
			title: module?.title ?? "",
			summary: module?.summary ?? "",
			body: module?.body ?? "",
			link_title: module?.link_title ?? "",
			link_url: module?.link_url ?? "",
			category: module?.category ?? "",
			is_published: module?.is_published ?? false,
			position: module?.position ?? 0,
		},
	});

	const { errors } = form.formState;
	const hasLinkError =
		errors.link_url !== undefined || errors.link_title !== undefined;
	const hasPositionError = errors.position !== undefined;
	// Fechadas por padrão para encurtar o formulário; o link salvo abre a dele.
	const [isLinkOpen, setIsLinkOpen] = useState(
		Boolean(module?.link_url || module?.link_title),
	);
	const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
	// Erro num campo recolhido abre a seção, senão a mensagem ficaria escondida.
	useEffect(() => {
		if (hasLinkError) {
			setIsLinkOpen(true);
		}
	}, [hasLinkError]);
	useEffect(() => {
		if (hasPositionError) {
			setIsAdvancedOpen(true);
		}
	}, [hasPositionError]);

	const submit = (values: ModuleValues) =>
		onSave(values).catch((error: unknown) =>
			applyApiErrorToForm(error, form.setError, MODULE_FIELDS),
		);

	return (
		<Form {...form}>
			<form
				id={formId}
				noValidate
				className="grid gap-4"
				onSubmit={form.handleSubmit(submit)}
			>
				<FormRootMessage />
				<FormField
					control={form.control}
					name="title"
					render={({ field }) => (
						<FormItem>
							<FormLabel variant="field" density="compact">
								Título
							</FormLabel>
							<FormControl>
								<Input density="compact" autoComplete="off" {...field} />
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={form.control}
					name="summary"
					render={({ field }) => (
						<FormItem>
							<FormLabel variant="field" density="compact">
								Resumo
							</FormLabel>
							<FormControl>
								<Input density="compact" autoComplete="off" {...field} />
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={form.control}
					name="body"
					render={({ field }) => (
						<FormItem>
							<FormLabel variant="field" density="compact">
								Conteúdo (Markdown)
							</FormLabel>
							<FormControl>
								<Textarea density="compact" {...field} />
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<div className="grid items-start gap-4 md:grid-cols-2">
					<FormField
						control={form.control}
						name="category"
						render={({ field, fieldState }) => (
							<FormItem>
								{/* Nome do grupo: `label` só nomeia um controle, e aqui são vários. */}
								<Label
									asChild
									variant="field"
									density="compact"
									data-error={!!fieldState.error}
								>
									<span id={categoryLabelId}>Categoria</span>
								</Label>
								<FormControl>
									<RadioGroup
										ref={field.ref}
										aria-labelledby={categoryLabelId}
										value={field.value}
										onValueChange={field.onChange}
										onBlur={field.onBlur}
										// Meia largura: duas opções por linha em vez das quatro do frame.
										className="gap-y-2 lg:grid-cols-2"
									>
										{categories.map((category) => (
											<CategoryOption key={category.id} category={category} />
										))}
									</RadioGroup>
								</FormControl>
								<FormMessage />
							</FormItem>
						)}
					/>
					<FormField
						control={form.control}
						name="is_published"
						render={({ field }) => (
							<FormItem className="w-full max-w-85.75">
								<FormLabel variant="field" density="compact">
									Visibilidade
								</FormLabel>
								<Select
									value={field.value ? PUBLISHED_OPTION : DRAFT_OPTION}
									onValueChange={(option) =>
										field.onChange(option === PUBLISHED_OPTION)
									}
								>
									<FormControl>
										<SelectTrigger
											ref={field.ref}
											variant={visibilityVariant}
											density="compact"
											onBlur={field.onBlur}
										>
											<SelectValue />
										</SelectTrigger>
									</FormControl>
									<SelectContent>
										<SelectItem value={PUBLISHED_OPTION}>
											{MODULE_PUBLICATION_LABELS.published}
										</SelectItem>
										<SelectItem value={DRAFT_OPTION}>
											{MODULE_PUBLICATION_LABELS.draft}
										</SelectItem>
									</SelectContent>
								</Select>
								<FormMessage />
							</FormItem>
						)}
					/>
				</div>

				<FormSection
					title="Link externo (opcional)"
					open={isLinkOpen}
					onOpenChange={setIsLinkOpen}
				>
					<div className="grid items-start gap-4 md:grid-cols-2">
						<FormField
							control={form.control}
							name="link_title"
							render={({ field }) => (
								<FormItem>
									<FormLabel variant="field" density="compact">
										Título do link
									</FormLabel>
									<FormControl>
										<Input density="compact" autoComplete="off" {...field} />
									</FormControl>
									<FormMessage />
								</FormItem>
							)}
						/>
						<FormField
							control={form.control}
							name="link_url"
							render={({ field }) => (
								<FormItem>
									<FormLabel variant="field" density="compact">
										Link (URL)
									</FormLabel>
									<FormControl aria-describedby={linkHintId}>
										<Input
											density="compact"
											type="url"
											inputMode="url"
											autoComplete="off"
											{...field}
										/>
									</FormControl>
									<p id={linkHintId} className="text-xs text-foreground">
										Ex.: vídeo do YouTube. Use https://
									</p>
									<FormMessage />
								</FormItem>
							)}
						/>
					</div>
					{savedModule?.link_url && (
						<SavedLink
							url={savedModule.link_url}
							title={savedModule.link_title}
						/>
					)}
				</FormSection>

				<FormSection
					title="Avançado"
					open={isAdvancedOpen}
					onOpenChange={setIsAdvancedOpen}
				>
					<FormField
						control={form.control}
						name="position"
						render={({ field }) => (
							<FormItem className="w-full max-w-xs">
								<FormLabel variant="field" density="compact">
									Posição
								</FormLabel>
								<FormControl>
									<Input
										density="compact"
										type="number"
										inputMode="numeric"
										min={0}
										step={1}
										{...field}
										// Campo vazio vira NaN no formulário; o input precisa de string.
										value={Number.isNaN(field.value) ? "" : field.value}
										onChange={(event) =>
											field.onChange(event.target.valueAsNumber)
										}
									/>
								</FormControl>
								<FormMessage />
							</FormItem>
						)}
					/>
				</FormSection>
			</form>
		</Form>
	);
}

type FormSectionProps = {
	title: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	children: ReactNode;
};

/** Grupo de campos recolhível, no padrão do "Avançado" do diálogo de modelo de IA. */
function FormSection({
	title,
	open,
	onOpenChange,
	children,
}: FormSectionProps) {
	return (
		<Collapsible open={open} onOpenChange={onOpenChange}>
			<CollapsibleTrigger asChild>
				<Button variant="ghost" className="-ml-4 px-4">
					<ChevronDown
						aria-hidden="true"
						className={
							open
								? "rotate-180 motion-safe:transition-transform"
								: "motion-safe:transition-transform"
						}
					/>
					{title}
				</Button>
			</CollapsibleTrigger>
			<CollapsibleContent className="grid gap-4 pt-2">
				{children}
			</CollapsibleContent>
		</Collapsible>
	);
}

function CategoryOption({ category }: { category: WellbeingCategory }) {
	const optionId = useId();

	return (
		<div className="flex items-center gap-2">
			<RadioGroupItem id={optionId} value={category.id} />
			<Label htmlFor={optionId} variant="option" density="compact">
				{category.name}
			</Label>
		</div>
	);
}

/** Link já salvo no conteúdo, para conferir o destino antes de trocá-lo. */
function SavedLink({ url, title }: { url: string; title: string }) {
	return (
		<p className="text-sm text-foreground">
			Link salvo:{" "}
			{/* `url` vem da API, que só aceita https público: nunca é montada aqui. */}
			<a
				href={url}
				target="_blank"
				rel="noopener noreferrer"
				className="rounded-lg font-medium underline outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
			>
				{title} <span className="sr-only">(abre em nova aba)</span>
			</a>
		</p>
	);
}
