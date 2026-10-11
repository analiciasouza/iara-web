import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog";
import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";
import { useReturnFocus } from "./use-return-focus";

// Adaptado do `alert-dialog` do shadcn/ui: confirmação que interrompe a tarefa
// (`role="alertdialog"`) e não fecha com clique fora.

function AlertDialog(props: ComponentProps<typeof AlertDialogPrimitive.Root>) {
	return <AlertDialogPrimitive.Root data-slot="alert-dialog" {...props} />;
}

function AlertDialogContent({
	className,
	...props
}: ComponentProps<typeof AlertDialogPrimitive.Content>) {
	const returnFocus = useReturnFocus();
	return (
		<AlertDialogPrimitive.Portal>
			<AlertDialogPrimitive.Overlay
				data-slot="alert-dialog-overlay"
				className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-overlay/50 p-4 backdrop-blur-sm"
			>
				<AlertDialogPrimitive.Content
					data-slot="alert-dialog-content"
					className={cn(
						"grid w-full max-w-xl gap-6 rounded-3xl bg-card p-8 text-card-foreground shadow-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
						className,
					)}
					{...returnFocus}
					{...props}
				/>
			</AlertDialogPrimitive.Overlay>
		</AlertDialogPrimitive.Portal>
	);
}

function AlertDialogTitle({
	className,
	...props
}: ComponentProps<typeof AlertDialogPrimitive.Title>) {
	return (
		<AlertDialogPrimitive.Title
			data-slot="alert-dialog-title"
			className={cn("text-2xl font-normal text-foreground", className)}
			{...props}
		/>
	);
}

function AlertDialogDescription({
	className,
	...props
}: ComponentProps<typeof AlertDialogPrimitive.Description>) {
	return (
		<AlertDialogPrimitive.Description
			data-slot="alert-dialog-description"
			className={cn("text-base text-foreground", className)}
			{...props}
		/>
	);
}

const AlertDialogCancel = AlertDialogPrimitive.Cancel;

export {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogTitle,
};
