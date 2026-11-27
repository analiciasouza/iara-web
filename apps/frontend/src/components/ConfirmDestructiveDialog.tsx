import { ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";
import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogTitle,
} from "#/components/ui/alert-dialog";
import { Button } from "#/components/ui/button";

type ConfirmDestructiveDialogProps = {
	/** A ação, ex.: "Desativar professor". */
	title: string;
	/** Consequência da ação, com o nome do item. */
	description: ReactNode;
	confirmLabel: string;
	pendingLabel: string;
	isPending: boolean;
	/** Erro da tentativa anterior, já em pt-BR. */
	errorMessage?: string;
	onConfirm: () => void;
	onClose: () => void;
};

/** Confirmação única das ações destrutivas do painel; montar só enquanto aberta. */
export default function ConfirmDestructiveDialog({
	title,
	description,
	confirmLabel,
	pendingLabel,
	isPending,
	errorMessage,
	onConfirm,
	onClose,
}: ConfirmDestructiveDialogProps) {
	return (
		<AlertDialog
			open
			onOpenChange={(open) => {
				// Com a ação em andamento, fechar esconderia o resultado dela.
				if (!open && !isPending) {
					onClose();
				}
			}}
		>
			<AlertDialogContent>
				<AlertDialogTitle>{title}</AlertDialogTitle>
				<ShieldAlert
					aria-hidden="true"
					className="mx-auto size-16 text-destructive"
				/>
				<AlertDialogDescription className="text-center">
					{description}
				</AlertDialogDescription>
				{errorMessage && (
					<p
						role="alert"
						className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
					>
						{errorMessage}
					</p>
				)}
				<div className="flex flex-wrap items-center justify-between gap-4">
					<AlertDialogCancel asChild>
						<Button variant="ghost-destructive" disabled={isPending}>
							Cancelar
						</Button>
					</AlertDialogCancel>
					{/* Botão comum, não AlertDialog.Action: o diálogo só fecha quando a ação termina. */}
					<Button
						variant="destructive"
						onClick={onConfirm}
						disabled={isPending}
					>
						{isPending ? pendingLabel : confirmLabel}
					</Button>
				</div>
			</AlertDialogContent>
		</AlertDialog>
	);
}
