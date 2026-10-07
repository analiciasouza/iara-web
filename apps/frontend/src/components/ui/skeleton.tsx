import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";

// Decorativo: quem anuncia o carregamento é a região de status da tela.
function Skeleton({ className, ...props }: ComponentProps<"div">) {
	return (
		<div
			aria-hidden="true"
			data-slot="skeleton"
			className={cn("rounded-lg bg-muted motion-safe:animate-pulse", className)}
			{...props}
		/>
	);
}

export { Skeleton };
