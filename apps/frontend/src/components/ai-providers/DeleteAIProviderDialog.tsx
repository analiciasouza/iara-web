import { type AIProvider, useDeleteAIProvider } from "#/api/ai-providers";
import ConfirmDestructiveDialog from "#/components/ConfirmDestructiveDialog";
import { getApiErrorSummary } from "#/lib/form-errors";

type DeleteAIProviderDialogProps = {
	provider: AIProvider;
	onClose: () => void;
	/** Recebe a confirmação em pt-BR para a tela exibir. */
	onSuccess: (message: string) => void;
};

/** Confirma a exclusão (`DELETE /ai/providers/{id}/`); montar só enquanto aberto. */
export default function DeleteAIProviderDialog({
	provider,
	onClose,
	onSuccess,
}: DeleteAIProviderDialogProps) {
	const deleteProvider = useDeleteAIProvider();

	return (
		<ConfirmDestructiveDialog
			title="Excluir modelo de IA"
			description={
				<>
					O modelo "{provider.name}" será excluído. Esta ação não pode ser
					desfeita.
				</>
			}
			confirmLabel="Excluir"
			pendingLabel="Excluindo…"
			isPending={deleteProvider.isPending}
			errorMessage={
				// A recusa de excluir o ativo chega em `details.is_active`.
				deleteProvider.isError
					? getApiErrorSummary(deleteProvider.error)
					: undefined
			}
			onConfirm={() =>
				deleteProvider.mutate(provider.id, {
					onSuccess: () => onSuccess(`Modelo ${provider.name} excluído.`),
				})
			}
			onClose={onClose}
		/>
	);
}
