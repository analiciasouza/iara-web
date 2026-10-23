import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { getErrorMessage } from "#/api/errors";
import {
	useCreateWellbeingModule,
	useUpdateWellbeingModule,
	useUploadWellbeingMedia,
	useWellbeingCategories,
	type WellbeingCategory,
	type WellbeingModule,
} from "#/api/wellbeing";
import ErrorState from "#/components/ErrorState";
import FormActions from "#/components/FormActions";
import StatusNotice from "#/components/StatusNotice";
import { Button } from "#/components/ui/button";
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
	const uploadMedia = useUploadWellbeingMedia();
	// No cadastro, o id só existe depois do primeiro "Salvar".
	const [moduleId, setModuleId] = useState(module?.id ?? null);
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
		setNotice(
			`Conteúdo ${values.title} cadastrado. Agora você pode adicionar anexos.`,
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
							onSave={save}
						/>
						{moduleId ? (
							<ModuleMediaSection
								moduleId={moduleId}
								uploadMedia={uploadMedia}
								onNotice={setNotice}
							/>
						) : (
							// O upload exige o id do conteúdo; sem este aviso o cadastro parece não ter anexos.
							<p className="text-sm text-muted-foreground">
								Salve o conteúdo para adicionar anexos.
							</p>
						)}
						<FormActions
							variant="page"
							formId={formId}
							submitLabel="Salvar"
							// Durante o envio de um anexo o rodapé trava, mas nada está sendo salvo.
							pendingLabel={isSaving ? "Salvando…" : "Salvar"}
							isPending={isSaving || uploadMedia.isPending}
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

// Só o óbvio é validado no cliente, espelhando os limites do backend; a
// validação que vale é a dele.
const moduleSchema = z.object({
	title: z
		.string()
		.trim()
		.min(1, { error: "Informe o título." })
		.max(200, { error: "O título deve ter no máximo 200 caracteres." }),
	summary: z.string().max(500, {
		error: "O resumo deve ter no máximo 500 caracteres.",
	}),
	body: z.string(),
	category: z.string().min(1, { error: "Selecione uma categoria." }),
	is_published: z.boolean(),
	position: z
		.number({ error: INTEGER_MESSAGE })
		.int({ error: INTEGER_MESSAGE })
		.min(0, { error: "A posição não pode ser negativa." }),
});

type ModuleValues = z.infer<typeof moduleSchema>;

const MODULE_FIELDS = [
	"title",
	"summary",
	"body",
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
	/** Rejeita com o erro do backend, que o formulário leva aos campos. */
	onSave: (values: ModuleValues) => Promise<void>;
};

function ModuleFields({
	formId,
	module,
	categories,
	isEditing,
	onSave,
}: ModuleFieldsProps) {
	const categoryLabelId = useId();
	const visibilityVariant = isEditing ? "filled-primary" : "filled-secondary";
	const form = useForm<ModuleValues>({
		resolver: zodResolver(moduleSchema),
		defaultValues: {
			title: module?.title ?? "",
			summary: module?.summary ?? "",
			body: module?.body ?? "",
			category: module?.category ?? "",
			is_published: module?.is_published ?? false,
			position: module?.position ?? 0,
		},
	});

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
							<FormLabel variant="field">Título</FormLabel>
							<FormControl>
								<Input autoComplete="off" {...field} />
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
							<FormLabel variant="field">Resumo</FormLabel>
							<FormControl>
								<Input autoComplete="off" {...field} />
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
							<FormLabel variant="field">Conteúdo (Markdown)</FormLabel>
							<FormControl>
								<Textarea {...field} />
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={form.control}
					name="category"
					render={({ field, fieldState }) => (
						<FormItem>
							{/* Nome do grupo: `label` só nomeia um controle, e aqui são vários. */}
							<Label asChild variant="field" data-error={!!fieldState.error}>
								<span id={categoryLabelId}>Categoria</span>
							</Label>
							<FormControl>
								<RadioGroup
									ref={field.ref}
									aria-labelledby={categoryLabelId}
									value={field.value}
									onValueChange={field.onChange}
									onBlur={field.onBlur}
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
				<div className="flex flex-wrap items-start gap-x-6 gap-y-4">
					<FormField
						control={form.control}
						name="is_published"
						render={({ field }) => (
							<FormItem className="w-full max-w-85.75">
								<FormLabel variant="field">Visibilidade</FormLabel>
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
					<FormField
						control={form.control}
						name="position"
						render={({ field }) => (
							<FormItem className="w-full max-w-85.75">
								<FormLabel variant="field">Posição</FormLabel>
								<FormControl>
									<Input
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
				</div>
			</form>
		</Form>
	);
}

function CategoryOption({ category }: { category: WellbeingCategory }) {
	const optionId = useId();

	return (
		<div className="flex items-center gap-2">
			<RadioGroupItem id={optionId} value={category.id} />
			<Label htmlFor={optionId} variant="option">
				{category.name}
			</Label>
		</div>
	);
}
