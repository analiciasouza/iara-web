import { getErrorMessage } from "#/api/errors";
import {
	useUpdateWellbeingCategory,
	type WellbeingCategory,
} from "#/api/wellbeing";
import ConfirmDestructiveDialog from "#/components/ConfirmDestructiveDialog";

type DeactivateCategoryDialogProps = {
	category: WellbeingCategory;
	onClose: () => void;
	/** Recebe a confirmação em pt-BR para a tela exibir. */
	onSuccess: (message: string) => void;
};

/** Confirma a desativação (`PATCH` com `is_active: false`); montar só enquanto aberto. */
export default function DeactivateCategoryDialog({
	category,
	onClose,
	onSuccess,
}: DeactivateCategoryDialogProps) {
	const updateCategory = useUpdateWellbeingCategory();

	return (
		<ConfirmDestructiveDialog
			title="Desativar categoria"
			description={
				<>
					A categoria "{category.name}" e os conteúdos dela deixarão de aparecer
					no app do professor. Nada é excluído, e a categoria pode ser reativada
					depois, pela edição.
				</>
			}
			confirmLabel="Desativar"
			pendingLabel="Desativando…"
			isPending={updateCategory.isPending}
			errorMessage={
				updateCategory.isError
					? getErrorMessage(updateCategory.error)
					: undefined
			}
			onConfirm={() =>
				updateCategory.mutate(
					{ id: category.id, changes: { is_active: false } },
					{
						onSuccess: () =>
							onSuccess(`Categoria ${category.name} desativada.`),
					},
				)
			}
			onClose={onClose}
		/>
	);
}
