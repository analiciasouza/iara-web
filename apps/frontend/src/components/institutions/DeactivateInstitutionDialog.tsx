import { getErrorMessage } from "#/api/errors";
import { type Institution, useUpdateInstitution } from "#/api/institutions";
import ConfirmDestructiveDialog from "#/components/ConfirmDestructiveDialog";

type DeactivateInstitutionDialogProps = {
	institution: Institution;
	onClose: () => void;
	/** Recebe a confirmação em pt-BR para a tela exibir. */
	onSuccess: (message: string) => void;
};

/** Confirma a desativação (`PATCH` com `is_active: false`); montar só enquanto aberto. */
export default function DeactivateInstitutionDialog({
	institution,
	onClose,
	onSuccess,
}: DeactivateInstitutionDialogProps) {
	const updateInstitution = useUpdateInstitution();

	return (
		<ConfirmDestructiveDialog
			title="Desativar instituição"
			description={
				<>
					{institution.name} deixará de aceitar novos vínculos. Os professores
					já vinculados continuam usando o app. A instituição pode ser reativada
					depois, pela edição.
				</>
			}
			confirmLabel="Desativar"
			pendingLabel="Desativando…"
			isPending={updateInstitution.isPending}
			errorMessage={
				updateInstitution.isError
					? getErrorMessage(updateInstitution.error)
					: undefined
			}
			onConfirm={() =>
				updateInstitution.mutate(
					{ id: institution.id, changes: { is_active: false } },
					{
						onSuccess: () =>
							onSuccess(`Instituição ${institution.name} desativada.`),
					},
				)
			}
			onClose={onClose}
		/>
	);
}
