import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useCreateInstitution } from "#/api/institutions";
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

const createInstitutionSchema = z.object({
	name: z.string().trim().min(1, { error: "Informe o nome da instituição." }),
});

type CreateInstitutionValues = z.infer<typeof createInstitutionSchema>;

const CREATE_INSTITUTION_FIELDS = ["name"] as const;

type CreateInstitutionDialogProps = {
	onClose: () => void;
	/** Recebe a confirmação em pt-BR para a tela exibir. */
	onSuccess: (message: string) => void;
};

/** Cadastro de instituição (`POST /institutions/`); montar só enquanto aberto. */
export default function CreateInstitutionDialog({
	onClose,
	onSuccess,
}: CreateInstitutionDialogProps) {
	const form = useForm<CreateInstitutionValues>({
		resolver: zodResolver(createInstitutionSchema),
		defaultValues: { name: "" },
	});
	const createInstitution = useCreateInstitution();

	const submit = (values: CreateInstitutionValues) =>
		createInstitution.mutate(values, {
			onSuccess: (created) =>
				onSuccess(`Instituição ${created.name} cadastrada.`),
			onError: (error) =>
				applyApiErrorToForm(error, form.setError, CREATE_INSTITUTION_FIELDS),
		});

	return (
		<Dialog
			open
			onOpenChange={(open) => {
				// Com o envio em andamento, fechar esconderia o resultado dele.
				if (!open && !createInstitution.isPending) {
					onClose();
				}
			}}
		>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Cadastrar instituição</DialogTitle>
					<DialogDescription>
						Informe o nome da escola ou rede de ensino.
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
									<FormLabel>Nome da instituição</FormLabel>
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
							isPending={createInstitution.isPending}
							onCancel={onClose}
						/>
					</form>
				</Form>
			</DialogContent>
		</Dialog>
	);
}
