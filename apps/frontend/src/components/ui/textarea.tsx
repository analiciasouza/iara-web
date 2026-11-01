import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";
import { fieldBoxClass } from "./input";

// Adaptado do `textarea` do shadcn/ui, na mesma caixa do Input.
const textareaVariants = cva(fieldBoxClass, {
	variants: {
		density: {
			default: "min-h-38.5 rounded-2xl p-3 text-field",
			// Altura menor; só cresce na vertical, para não quebrar a largura do formulário.
			compact: "min-h-24 resize-y rounded-xl px-3 py-2 text-sm",
		},
	},
	defaultVariants: { density: "default" },
});

type TextareaProps = ComponentProps<"textarea"> &
	VariantProps<typeof textareaVariants>;

function Textarea({ className, density, ...props }: TextareaProps) {
	return (
		<textarea
			data-slot="textarea"
			className={cn(textareaVariants({ density }), className)}
			{...props}
		/>
	);
}

export { Textarea };
