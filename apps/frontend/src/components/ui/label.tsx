import * as LabelPrimitive from "@radix-ui/react-label";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";

const labelVariants = cva(
	"leading-none select-none data-[error=true]:text-destructive",
	{
		variants: {
			variant: {
				default: "text-sm font-medium text-foreground",
				// Rótulo do formulário de conteúdo ("Categoria", "Visibilidade").
				field: "text-sm font-medium text-label",
				// Texto ao lado de um botão de opção.
				option: "text-sm font-normal text-foreground",
			},
			// Login: acompanha o `Input` `comfortable` do layout de autenticação.
			density: {
				default: "",
				comfortable: "text-base",
			},
		},
		defaultVariants: { variant: "default", density: "default" },
	},
);

type LabelProps = ComponentProps<typeof LabelPrimitive.Root> &
	VariantProps<typeof labelVariants>;

function Label({ className, variant, density, ...props }: LabelProps) {
	return (
		<LabelPrimitive.Root
			data-slot="label"
			className={cn(labelVariants({ variant, density }), className)}
			{...props}
		/>
	);
}

export { Label };
