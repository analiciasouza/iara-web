import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";

// Adaptado do `textarea` do shadcn/ui, na mesma caixa do Input.
function Textarea({ className, ...props }: ComponentProps<"textarea">) {
	return (
		<textarea
			data-slot="textarea"
			className={cn(
				"min-h-38.5 w-full min-w-0 rounded-2xl border border-input bg-background p-3 text-field text-foreground shadow-field outline-none transition-[color,box-shadow] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20",
				className,
			)}
			{...props}
		/>
	);
}

export { Textarea };
