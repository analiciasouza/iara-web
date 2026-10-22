import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useCreateTeacher } from "#/api/teachers";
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

// Só o óbvio é validado no cliente; a validação que vale é a do backend.
const createTeacherSchema = z.object({
	name: z.string().trim().min(1, { error: "Informe o nome." }),
	email: z.email({ error: "Informe um e-mail válido." }),
});

type CreateTeacherValues = z.infer<typeof createTeacherSchema>;

const CREATE_TEACHER_FIELDS = ["name", "email"] as const;

type CreateTeacherDialogProps = {
	onClose: () => void;
	/** Recebe a confirmação em pt-BR para a tela exibir. */
	onSuccess: (message: string) => void;
};

/** Cadastro de professor (`POST /teachers/`); montar só enquanto aberto. */
export default function CreateTeacherDialog({
	onClose,
	onSuccess,
}: CreateTeacherDialogProps) {
	const form = useForm<CreateTeacherValues>({
		resolver: zodResolver(createTeacherSchema),
		defaultValues: { name: "", email: "" },
	});
	const createTeacher = useCreateTeacher();

	const submit = (values: CreateTeacherValues) =>
		createTeacher.mutate(values, {
			onSuccess: () =>
				onSuccess(
					`Professor ${values.name} cadastrado. Enviamos para ${values.email} o link para definir a senha.`,
				),
			onError: (error) =>
				applyApiErrorToForm(error, form.setError, CREATE_TEACHER_FIELDS),
		});

	return (
		<Dialog
			open
			onOpenChange={(open) => {
				// Com o envio em andamento, fechar esconderia o resultado dele.
				if (!open && !createTeacher.isPending) {
					onClose();
				}
			}}
		>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Cadastrar professor</DialogTitle>
					<DialogDescription>
						Informe o nome e o e-mail da conta do professor.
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
							name="email"
							render={({ field }) => (
								<FormItem>
									<FormLabel>E-mail</FormLabel>
									<FormControl>
										<Input type="email" autoComplete="off" {...field} />
									</FormControl>
									<FormMessage />
								</FormItem>
							)}
						/>
						<FormActions
							submitLabel="Salvar alterações"
							pendingLabel="Salvando…"
							isPending={createTeacher.isPending}
							onCancel={onClose}
						/>
					</form>
				</Form>
			</DialogContent>
		</Dialog>
	);
}
