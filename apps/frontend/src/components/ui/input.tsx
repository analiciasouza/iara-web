import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";

// Campo "lavanda" do design: fundo da área de conteúdo, borda clara e sombra
// curta para baixo. O rótulo fica acima, fora do campo.
function Input({ className, type, ...props }: ComponentProps<"input">) {
	return (
		<input
			type={type}
			data-slot="input"
			className={cn(
				"h-12 w-full min-w-0 rounded-2xl border border-input bg-background p-3 text-field text-foreground shadow-field outline-none transition-[color,box-shadow] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20",
				className,
			)}
			{...props}
		/>
	);
}

export { Input };
