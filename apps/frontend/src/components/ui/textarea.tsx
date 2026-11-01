import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";
import { fieldBoxClass } from "./input";

// Adaptado do `textarea` do shadcn/ui, na mesma caixa do Input. Só cresce na
// vertical, para não quebrar a largura do formulário.
function Textarea({ className, ...props }: ComponentProps<"textarea">) {
	return (
		<textarea
			data-slot="textarea"
			className={cn(
				fieldBoxClass,
				"min-h-24 resize-y rounded-xl px-3 py-2 text-sm",
				className,
			)}
			{...props}
		/>
	);
}

export { Textarea };
