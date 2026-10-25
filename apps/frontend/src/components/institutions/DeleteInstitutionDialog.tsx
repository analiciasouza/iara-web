import { type Institution, useDeleteInstitution } from "#/api/institutions";
import ConfirmDestructiveDialog from "#/components/ConfirmDestructiveDialog";
import { getApiErrorSummary } from "#/lib/form-errors";

type DeleteInstitutionDialogProps = {
	institution: Institution;
	onClose: () => void;
	/** Recebe a confirmação em pt-BR para a tela exibir. */
	onSuccess: (message: string) => void;
};

/** Confirma a exclusão (`DELETE /institutions/{id}/`); montar só enquanto aberto. */
export default function DeleteInstitutionDialog({
	institution,
	onClose,
	onSuccess,
}: DeleteInstitutionDialogProps) {
	const deleteInstitution = useDeleteInstitution();

	return (
		<ConfirmDestructiveDialog
			title="Excluir instituição"
			description={
				<>
					A instituição "{institution.name}" será excluída. Esta ação não pode
					ser desfeita. Só é possível excluir instituição sem professores
					vinculados.
				</>
			}
			confirmLabel="Excluir"
			pendingLabel="Excluindo…"
			isPending={deleteInstitution.isPending}
			errorMessage={
				// A recusa por professores vinculados chega em `details.memberships`.
				deleteInstitution.isError
					? getApiErrorSummary(deleteInstitution.error)
					: undefined
			}
			onConfirm={() =>
				deleteInstitution.mutate(institution.id, {
					onSuccess: () =>
						onSuccess(`Instituição ${institution.name} excluída.`),
				})
			}
			onClose={onClose}
		/>
	);
}
