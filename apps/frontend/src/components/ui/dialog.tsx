import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";
import { Button } from "./button";
import { useReturnFocus } from "./use-return-focus";

// Adaptado do `dialog` do shadcn/ui. Foco preso e `Esc` vêm do Radix; a
// devolução do foco a quem abriu, de `useReturnFocus`.

function Dialog(props: ComponentProps<typeof DialogPrimitive.Root>) {
	return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function DialogContent({
	className,
	children,
	...props
}: ComponentProps<typeof DialogPrimitive.Content>) {
	const returnFocus = useReturnFocus();
	return (
		<DialogPrimitive.Portal>
			{/* O conteúdo fica dentro do overlay, que rola: um diálogo mais alto que a tela continua alcançável. */}
			<DialogPrimitive.Overlay
				data-slot="dialog-overlay"
				className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-overlay/50 p-4 backdrop-blur-sm"
			>
				<DialogPrimitive.Content
					data-slot="dialog-content"
					className={cn(
						"relative grid w-full max-w-xl gap-6 rounded-3xl bg-card p-8 text-card-foreground shadow-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
						className,
					)}
					{...returnFocus}
					{...props}
				>
					{children}
					<DialogPrimitive.Close asChild>
						<Button
							variant="ghost"
							size="icon"
							aria-label="Fechar"
							className="absolute top-6 right-6"
						>
							<X aria-hidden="true" />
						</Button>
					</DialogPrimitive.Close>
				</DialogPrimitive.Content>
			</DialogPrimitive.Overlay>
		</DialogPrimitive.Portal>
	);
}

function DialogHeader({ className, ...props }: ComponentProps<"div">) {
	return (
		<div
			data-slot="dialog-header"
			// pr-12: o título não passa por baixo do botão de fechar.
			className={cn("grid gap-2 pr-12", className)}
			{...props}
		/>
	);
}

function DialogTitle({
	className,
	...props
}: ComponentProps<typeof DialogPrimitive.Title>) {
	return (
		<DialogPrimitive.Title
			data-slot="dialog-title"
			className={cn("text-2xl font-normal text-foreground", className)}
			{...props}
		/>
	);
}

function DialogDescription({
	className,
	...props
}: ComponentProps<typeof DialogPrimitive.Description>) {
	return (
		<DialogPrimitive.Description
			data-slot="dialog-description"
			className={cn("text-sm text-foreground", className)}
			{...props}
		/>
	);
}

export { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle };
