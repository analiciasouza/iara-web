import {
	useDeleteWellbeingCategory,
	type WellbeingCategory,
} from "#/api/wellbeing";
import ConfirmDestructiveDialog from "#/components/ConfirmDestructiveDialog";
import { getApiErrorSummary } from "#/lib/form-errors";

type DeleteCategoryDialogProps = {
	category: WellbeingCategory;
	onClose: () => void;
	/** Recebe a confirmação em pt-BR para a tela exibir. */
	onSuccess: (message: string) => void;
};

/** Confirma a exclusão (`DELETE /wellbeing/categories/{id}/`); montar só enquanto aberto. */
export default function DeleteCategoryDialog({
	category,
	onClose,
	onSuccess,
}: DeleteCategoryDialogProps) {
	const deleteCategory = useDeleteWellbeingCategory();

	return (
		<ConfirmDestructiveDialog
			title="Excluir categoria"
			description={
				<>
					A categoria "{category.name}" será excluída. Esta ação não pode ser
					desfeita. Só é possível excluir categoria sem conteúdo vinculado.
				</>
			}
			confirmLabel="Excluir"
			pendingLabel="Excluindo…"
			isPending={deleteCategory.isPending}
			errorMessage={
				// A recusa por conteúdo vinculado chega em `details.modules`.
				deleteCategory.isError
					? getApiErrorSummary(deleteCategory.error)
					: undefined
			}
			onConfirm={() =>
				deleteCategory.mutate(category.id, {
					onSuccess: () => onSuccess(`Categoria ${category.name} excluída.`),
				})
			}
			onClose={onClose}
		/>
	);
}
