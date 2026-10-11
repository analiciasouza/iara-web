import { getErrorMessage } from "#/api/errors";
import { type Teacher, useUpdateTeacher } from "#/api/teachers";
import ConfirmDestructiveDialog from "#/components/ConfirmDestructiveDialog";

type DeactivateTeacherDialogProps = {
	teacher: Teacher;
	onClose: () => void;
	/** Recebe a confirmação em pt-BR para a tela exibir. */
	onSuccess: (message: string) => void;
};

/** Confirma a desativação (`PATCH` com `is_active: false`); montar só enquanto aberto. */
export default function DeactivateTeacherDialog({
	teacher,
	onClose,
	onSuccess,
}: DeactivateTeacherDialogProps) {
	const updateTeacher = useUpdateTeacher();

	return (
		<ConfirmDestructiveDialog
			title="Desativar professor"
			description={
				<>
					{teacher.name} ({teacher.email}) perderá o acesso à plataforma. A
					conta pode ser reativada depois, pela edição.
				</>
			}
			confirmLabel="Desativar"
			pendingLabel="Desativando…"
			isPending={updateTeacher.isPending}
			errorMessage={
				updateTeacher.isError ? getErrorMessage(updateTeacher.error) : undefined
			}
			onConfirm={() =>
				updateTeacher.mutate(
					{ id: teacher.id, changes: { is_active: false } },
					{
						onSuccess: () => onSuccess(`Professor ${teacher.name} desativado.`),
					},
				)
			}
			onClose={onClose}
		/>
	);
}
