import { getErrorMessage } from "#/api/errors";
import {
	useDeleteWellbeingModule,
	type WellbeingModule,
} from "#/api/wellbeing";
import ConfirmDestructiveDialog from "#/components/ConfirmDestructiveDialog";

type DeleteModuleDialogProps = {
	module: WellbeingModule;
	onClose: () => void;
	/** Recebe a confirmação em pt-BR para a tela exibir. */
	onSuccess: (message: string) => void;
};

/** Confirma a exclusão (`DELETE /wellbeing/modules/{id}/`); montar só enquanto aberto. */
export default function DeleteModuleDialog({
	module,
	onClose,
	onSuccess,
}: DeleteModuleDialogProps) {
	const deleteModule = useDeleteWellbeingModule();

	return (
		<ConfirmDestructiveDialog
			title="Excluir conteúdo"
			description={
				<>
					O conteúdo "{module.title}" e os anexos dele serão excluídos. Esta
					ação não pode ser desfeita.
				</>
			}
			confirmLabel="Excluir"
			pendingLabel="Excluindo…"
			isPending={deleteModule.isPending}
			errorMessage={
				deleteModule.isError ? getErrorMessage(deleteModule.error) : undefined
			}
			onConfirm={() =>
				deleteModule.mutate(module.id, {
					onSuccess: () => onSuccess(`Conteúdo ${module.title} excluído.`),
				})
			}
			onClose={onClose}
		/>
	);
}
