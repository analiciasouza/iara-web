import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useCreateWellbeingCategory } from "#/api/wellbeing";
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
import { applyApiErrorToForm } from "#/lib/form-errors";

const createCategorySchema = z.object({
	name: z.string().trim().min(1, { error: "Informe o nome da categoria." }),
});

type CreateCategoryValues = z.infer<typeof createCategorySchema>;

const CREATE_CATEGORY_FIELDS = ["name"] as const;

type CreateCategoryDialogProps = {
	onClose: () => void;
	/** Recebe a confirmação em pt-BR para a tela exibir. */
	onSuccess: (message: string) => void;
};

/** Cadastro de categoria (`POST /wellbeing/categories/`); montar só enquanto aberto. */
export default function CreateCategoryDialog({
	onClose,
	onSuccess,
}: CreateCategoryDialogProps) {
	const form = useForm<CreateCategoryValues>({
		resolver: zodResolver(createCategorySchema),
		defaultValues: { name: "" },
	});
	const createCategory = useCreateWellbeingCategory();

	const submit = (values: CreateCategoryValues) =>
		createCategory.mutate(values, {
			onSuccess: (created) =>
				onSuccess(`Categoria ${created.name} cadastrada.`),
			onError: (error) =>
				applyApiErrorToForm(error, form.setError, CREATE_CATEGORY_FIELDS),
		});

	return (
		<Dialog
			open
			onOpenChange={(open) => {
				// Com o envio em andamento, fechar esconderia o resultado dele.
				if (!open && !createCategory.isPending) {
					onClose();
				}
			}}
		>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Cadastrar categoria</DialogTitle>
					<DialogDescription>
						A categoria agrupa os conteúdos de bem-estar no app do professor.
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
						<FormActions
							submitLabel="Cadastrar"
							pendingLabel="Cadastrando…"
							isPending={createCategory.isPending}
							onCancel={onClose}
						/>
					</form>
				</Form>
			</DialogContent>
		</Dialog>
	);
}
