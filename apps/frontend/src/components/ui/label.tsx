import * as LabelPrimitive from "@radix-ui/react-label";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";

const labelVariants = cva(
	"leading-none select-none data-[error=true]:text-destructive",
	{
		variants: {
			variant: {
				default: "text-base font-medium text-foreground",
				// Rótulo do formulário de conteúdo ("Categoria", "Visibilidade").
				field: "text-lg font-medium text-label",
				// Texto ao lado de um botão de opção.
				option: "text-base font-normal text-foreground",
			},
		},
		defaultVariants: { variant: "default" },
	},
);

type LabelProps = ComponentProps<typeof LabelPrimitive.Root> &
	VariantProps<typeof labelVariants>;

function Label({ className, variant, ...props }: LabelProps) {
	return (
		<LabelPrimitive.Root
			data-slot="label"
			className={cn(labelVariants({ variant }), className)}
			{...props}
		/>
	);
}

export { Label };
