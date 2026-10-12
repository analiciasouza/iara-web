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
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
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

type ModuleDialogProps = {
	/** Módulo em edição; ausente no cadastro. */
	module?: WellbeingModule;
	onClose: () => void;
	/** Recebe a confirmação em pt-BR para a tela exibir. */
	onSuccess: (message: string) => void;
};

/**
 * Cadastro e edição de módulo (`POST /wellbeing/modules/` e `PATCH .../{id}/`).
 * O envio de anexo exige o módulo salvo: no cadastro, o diálogo continua aberto
 * depois de salvar e passa a mostrar a área de anexos. Montar só enquanto aberto.
 */
export default function ModuleDialog({
	module,
	onClose,
	onSuccess,
}: ModuleDialogProps) {
	const categories = useWellbeingCategories();
	const createModule = useCreateWellbeingModule();
	const updateModule = useUpdateWellbeingModule();
	const uploadMedia = useUploadWellbeingMedia();
	// No cadastro, o id só existe depois do primeiro "Salvar".
	const [moduleId, setModuleId] = useState(module?.id ?? null);
	const [notice, setNotice] = useState<string | null>(null);
	const formId = useId();

	const isSaving = createModule.isPending || updateModule.isPending;
	const isBusy = isSaving || uploadMedia.isPending;
	const options = categories.data?.results;

	const save = async (values: ModuleValues) => {
		setNotice(null);
		if (moduleId) {
			await updateModule.mutateAsync({ id: moduleId, changes: values });
			onSuccess(`Módulo ${values.title} atualizado.`);
			return;
		}
		const created = await createModule.mutateAsync(values);
		setModuleId(created.id);
		setNotice(
			`Módulo ${values.title} cadastrado. Agora você pode adicionar anexos.`,
		);
	};

	return (
		<Dialog
			open
			onOpenChange={(open) => {
				// Com o envio em andamento, fechar esconderia o resultado dele.
				if (!open && !isBusy) {
					onClose();
				}
			}}
		>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>
						{moduleId ? "Editar módulo" : "Cadastrar módulo"}
					</DialogTitle>
					<DialogDescription>
						{moduleId
							? "Altere os dados do módulo e gerencie os anexos."
							: "Informe os dados do módulo. Os anexos são enviados depois de salvar."}
					</DialogDescription>
				</DialogHeader>

				{categories.isPending && (
					<div className="grid gap-2">
						<output className="sr-only">Carregando categorias…</output>
						<Skeleton className="h-5 w-32" />
						<Skeleton className="h-11 w-full" />
					</div>
				)}

				{/* Falha ao recarregar com a lista já em mãos não tira o formulário da tela. */}
				{!options && categories.isError && (
					<ErrorState
						message={getErrorMessage(categories.error)}
						onRetry={() => void categories.refetch()}
					/>
				)}

				{options?.length === 0 && (
					<p className="text-base text-foreground">
						Nenhuma categoria de bem-estar cadastrada. O módulo precisa de uma
						categoria para ser salvo.
					</p>
				)}

				{options && options.length > 0 && (
					<div>
						<StatusNotice message={notice} />
						<div className="grid gap-6">
							<ModuleForm
								formId={formId}
								module={module}
								categories={options}
								onSave={save}
							/>
							{moduleId && (
								<ModuleMediaSection
									moduleId={moduleId}
									uploadMedia={uploadMedia}
									onNotice={setNotice}
								/>
							)}
							<FormActions
								formId={formId}
								submitLabel="Salvar"
								// Durante o envio de um anexo o rodapé trava, mas nada está sendo salvo.
								pendingLabel={isSaving ? "Salvando…" : "Salvar"}
								isPending={isBusy}
								onCancel={onClose}
							/>
						</div>
					</div>
				)}
			</DialogContent>
		</Dialog>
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

type ModuleFormProps = {
	/** Liga o botão "Salvar", que fica no rodapé do diálogo, a este formulário. */
	formId: string;
	module?: WellbeingModule;
	categories: WellbeingCategory[];
	/** Rejeita com o erro do backend, que o formulário leva aos campos. */
	onSave: (values: ModuleValues) => Promise<void>;
};

function ModuleForm({ formId, module, categories, onSave }: ModuleFormProps) {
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
							<FormLabel>Título</FormLabel>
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
							<FormLabel>Resumo</FormLabel>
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
							<FormLabel>Conteúdo (Markdown)</FormLabel>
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
					render={({ field }) => (
						<FormItem>
							<FormLabel>Categoria</FormLabel>
							<Select value={field.value} onValueChange={field.onChange}>
								<FormControl>
									<SelectTrigger ref={field.ref} onBlur={field.onBlur}>
										<SelectValue placeholder="Selecione uma categoria" />
									</SelectTrigger>
								</FormControl>
								<SelectContent>
									{categories.map((category) => (
										<SelectItem key={category.id} value={category.id}>
											{category.name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							<FormMessage />
						</FormItem>
					)}
				/>
				<div className="grid gap-4 sm:grid-cols-2">
					<FormField
						control={form.control}
						name="is_published"
						render={({ field }) => (
							<FormItem>
								<FormLabel>Publicação</FormLabel>
								<Select
									value={field.value ? PUBLISHED_OPTION : DRAFT_OPTION}
									onValueChange={(option) =>
										field.onChange(option === PUBLISHED_OPTION)
									}
								>
									<FormControl>
										<SelectTrigger ref={field.ref} onBlur={field.onBlur}>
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
							<FormItem>
								<FormLabel>Posição</FormLabel>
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
