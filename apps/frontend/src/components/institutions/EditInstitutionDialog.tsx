import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { type Institution, useUpdateInstitution } from "#/api/institutions";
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
import { INSTITUTION_STATUS_LABELS } from "./institution-status";

const editInstitutionSchema = z.object({
	name: z.string().trim().min(1, { error: "Informe o nome da instituição." }),
	is_active: z.boolean(),
});

type EditInstitutionValues = z.infer<typeof editInstitutionSchema>;

const EDIT_INSTITUTION_FIELDS = ["name", "is_active"] as const;

// O Select do Radix só trabalha com string; o formulário guarda o booleano da API.
const ACTIVE_OPTION = "active";
const INACTIVE_OPTION = "inactive";

type EditInstitutionDialogProps = {
	institution: Institution;
	onClose: () => void;
	/** Recebe a confirmação em pt-BR para a tela exibir. */
	onSuccess: (message: string) => void;
};

/** Edição de nome e status (`PATCH /institutions/{id}/`); montar só enquanto aberto. */
export default function EditInstitutionDialog({
	institution,
	onClose,
	onSuccess,
}: EditInstitutionDialogProps) {
	const form = useForm<EditInstitutionValues>({
		resolver: zodResolver(editInstitutionSchema),
		defaultValues: {
			name: institution.name,
			is_active: institution.is_active,
		},
	});
	const updateInstitution = useUpdateInstitution();

	const submit = (values: EditInstitutionValues) =>
		updateInstitution.mutate(
			{ id: institution.id, changes: values },
			{
				onSuccess: () => onSuccess(`Instituição ${values.name} atualizada.`),
				onError: (error) =>
					applyApiErrorToForm(error, form.setError, EDIT_INSTITUTION_FIELDS),
			},
		);

	return (
		<Dialog
			open
			onOpenChange={(open) => {
				// Com o envio em andamento, fechar esconderia o resultado dele.
				if (!open && !updateInstitution.isPending) {
					onClose();
				}
			}}
		>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Editar instituição</DialogTitle>
					<DialogDescription>
						Instituição inativa não aceita vínculo novo; os professores já
						vinculados seguem usando o app.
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
												{INSTITUTION_STATUS_LABELS.active}
											</SelectItem>
											<SelectItem value={INACTIVE_OPTION}>
												{INSTITUTION_STATUS_LABELS.inactive}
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
							isPending={updateInstitution.isPending}
							onCancel={onClose}
						/>
					</form>
				</Form>
			</DialogContent>
		</Dialog>
	);
}
