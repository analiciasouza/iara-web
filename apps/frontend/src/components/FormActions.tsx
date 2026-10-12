import { Button } from "#/components/ui/button";
import { cn } from "#/lib/utils";

type FormActionsProps = {
	submitLabel: string;
	pendingLabel: string;
	isPending: boolean;
	onCancel: () => void;
	/** `id` do formulário, quando o rodapé fica fora do `<form>` que ele envia. */
	formId?: string;
	/** `page`: rodapé de formulário no cartão da página, com os botões de largura fixa do design. */
	variant?: "dialog" | "page";
};

/** Par de ações do rodapé de formulário: "Cancelar" antes da ação principal, à direita. */
export default function FormActions({
	submitLabel,
	pendingLabel,
	isPending,
	onCancel,
	formId,
	variant = "dialog",
}: FormActionsProps) {
	const isPageFooter = variant === "page";
	const buttonSize = isPageFooter ? "wide" : "default";

	return (
		<div
			className={cn(
				"flex flex-wrap justify-end pt-2",
				isPageFooter ? "gap-x-12 gap-y-4" : "gap-4",
			)}
		>
			<Button
				variant="outline-destructive"
				size={buttonSize}
				onClick={onCancel}
				disabled={isPending}
			>
				Cancelar
			</Button>
			<Button
				type="submit"
				size={buttonSize}
				form={formId}
				disabled={isPending}
			>
				{isPending ? pendingLabel : submitLabel}
			</Button>
		</div>
	);
}
