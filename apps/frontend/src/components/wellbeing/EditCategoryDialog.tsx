import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
	useUpdateWellbeingCategory,
	type WellbeingCategory,
} from "#/api/wellbeing";
import FormActions from "#/components/FormActions";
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
import { applyApiErrorToForm } from "#/lib/form-errors";
import { CATEGORY_STATUS_LABELS } from "./category-status";

const editCategorySchema = z.object({
	name: z.string().trim().min(1, { error: "Informe o nome da categoria." }),
	is_active: z.boolean(),
});

type EditCategoryValues = z.infer<typeof editCategorySchema>;

const EDIT_CATEGORY_FIELDS = ["name", "is_active"] as const;

// O Select do Radix só trabalha com string; o formulário guarda o booleano da API.
const ACTIVE_OPTION = "active";
const INACTIVE_OPTION = "inactive";

type EditCategoryDialogProps = {
	category: WellbeingCategory;
	onClose: () => void;
	/** Recebe a confirmação em pt-BR para a tela exibir. */
	onSuccess: (message: string) => void;
};

/** Edição de nome e status (`PATCH /wellbeing/categories/{id}/`); montar só enquanto aberto. */
export default function EditCategoryDialog({
	category,
	onClose,
	onSuccess,
}: EditCategoryDialogProps) {
	const form = useForm<EditCategoryValues>({
		resolver: zodResolver(editCategorySchema),
		defaultValues: {
			name: category.name,
			is_active: category.is_active,
		},
	});
	const updateCategory = useUpdateWellbeingCategory();

	const submit = (values: EditCategoryValues) =>
		updateCategory.mutate(
			{ id: category.id, changes: values },
			{
				onSuccess: () => onSuccess(`Categoria ${values.name} atualizada.`),
				onError: (error) =>
					applyApiErrorToForm(error, form.setError, EDIT_CATEGORY_FIELDS),
			},
		);

	return (
		<Dialog
			open
			onOpenChange={(open) => {
				// Com o envio em andamento, fechar esconderia o resultado dele.
				if (!open && !updateCategory.isPending) {
					onClose();
				}
			}}
		>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Editar categoria</DialogTitle>
					<DialogDescription>
						Categoria inativa some do app do professor, junto com os conteúdos
						dela. Nada é excluído.
					</DialogDescription>
				</DialogHeader>
				<Form {...form}>
					<form
						noValidate
						className="grid gap-4"
						onSubmit={form.handleSubmit(submit)}
					>
						<FormRootMessage />
						<FormField
							control={form.control}
							name="name"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Nome da categoria</FormLabel>
									<FormControl>
										<Input autoComplete="off" {...field} />
									</FormControl>
									<FormMessage />
								</FormItem>
							)}
						/>
						<FormField
							control={form.control}
							name="is_active"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Status</FormLabel>
									<Select
										value={field.value ? ACTIVE_OPTION : INACTIVE_OPTION}
										onValueChange={(option) =>
											field.onChange(option === ACTIVE_OPTION)
										}
									>
										<FormControl>
											<SelectTrigger ref={field.ref} onBlur={field.onBlur}>
												<SelectValue />
											</SelectTrigger>
										</FormControl>
										<SelectContent>
											<SelectItem value={ACTIVE_OPTION}>
												{CATEGORY_STATUS_LABELS.active}
											</SelectItem>
											<SelectItem value={INACTIVE_OPTION}>
												{CATEGORY_STATUS_LABELS.inactive}
											</SelectItem>
										</SelectContent>
									</Select>
									<FormMessage />
								</FormItem>
							)}
						/>
						<FormActions
							submitLabel="Salvar alterações"
							pendingLabel="Salvando…"
							isPending={updateCategory.isPending}
							onCancel={onClose}
						/>
					</form>
				</Form>
			</DialogContent>
		</Dialog>
	);
}
