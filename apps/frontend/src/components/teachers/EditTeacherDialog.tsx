import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { type Teacher, useUpdateTeacher } from "#/api/teachers";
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
import { TEACHER_STATUS_LABELS } from "./teacher-status";

// Só o óbvio é validado no cliente; a validação que vale é a do backend.
const editTeacherSchema = z.object({
	name: z.string().trim().min(1, { error: "Informe o nome." }),
	is_active: z.boolean(),
});

type EditTeacherValues = z.infer<typeof editTeacherSchema>;

const EDIT_TEACHER_FIELDS = ["name", "is_active"] as const;

// O Select do Radix só trabalha com string; o formulário guarda o booleano da API.
const ACTIVE_OPTION = "active";
const INACTIVE_OPTION = "inactive";

type EditTeacherDialogProps = {
	teacher: Teacher;
	onClose: () => void;
	/** Recebe a confirmação em pt-BR para a tela exibir. */
	onSuccess: (message: string) => void;
};

/** Edição de nome e status (`PATCH /teachers/{id}/`); montar só enquanto aberto. */
export default function EditTeacherDialog({
	teacher,
	onClose,
	onSuccess,
}: EditTeacherDialogProps) {
	const form = useForm<EditTeacherValues>({
		resolver: zodResolver(editTeacherSchema),
		defaultValues: { name: teacher.name, is_active: teacher.is_active },
	});
	const updateTeacher = useUpdateTeacher();

	const submit = (values: EditTeacherValues) =>
		updateTeacher.mutate(
			{ id: teacher.id, changes: values },
			{
				onSuccess: () => onSuccess(`Dados de ${values.name} atualizados.`),
				onError: (error) =>
					applyApiErrorToForm(error, form.setError, EDIT_TEACHER_FIELDS),
			},
		);

	return (
		<Dialog
			open
			onOpenChange={(open) => {
				// Com o envio em andamento, fechar esconderia o resultado dele.
				if (!open && !updateTeacher.isPending) {
					onClose();
				}
			}}
		>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Editar professor</DialogTitle>
					<DialogDescription>
						Conta {teacher.email}. O e-mail não pode ser alterado.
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
									<FormLabel>Nome completo</FormLabel>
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
												{TEACHER_STATUS_LABELS.active}
											</SelectItem>
											<SelectItem value={INACTIVE_OPTION}>
												{TEACHER_STATUS_LABELS.inactive}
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
							isPending={updateTeacher.isPending}
							onCancel={onClose}
						/>
					</form>
				</Form>
			</DialogContent>
		</Dialog>
	);
}
