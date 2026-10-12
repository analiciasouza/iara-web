import { Button } from "#/components/ui/button";

type FormActionsProps = {
	submitLabel: string;
	pendingLabel: string;
	isPending: boolean;
	onCancel: () => void;
	/** `id` do formulário, quando o rodapé fica fora do `<form>` que ele envia. */
	formId?: string;
};

/** Par de ações do rodapé de formulário: "Cancelar" antes da ação principal, à direita. */
export default function FormActions({
	submitLabel,
	pendingLabel,
	isPending,
	onCancel,
	formId,
}: FormActionsProps) {
	return (
		<div className="flex flex-wrap justify-end gap-4 pt-2">
			<Button
				variant="outline-destructive"
				onClick={onCancel}
				disabled={isPending}
			>
				Cancelar
			</Button>
			<Button type="submit" form={formId} disabled={isPending}>
				{isPending ? pendingLabel : submitLabel}
			</Button>
		</div>
	);
}
