import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";

const buttonVariants = cva(
	"inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
	{
		variants: {
			variant: {
				default: "bg-primary text-primary-foreground hover:bg-primary/90",
				outline:
					"border border-primary bg-card text-primary hover:bg-background",
				"outline-destructive":
					"border border-destructive bg-card text-destructive hover:bg-destructive/10",
				destructive:
					"bg-destructive text-destructive-foreground hover:bg-destructive/90",
				ghost: "text-foreground hover:bg-background",
				"ghost-destructive": "text-destructive hover:bg-destructive/10",
			},
			size: {
				default: "h-9 px-4",
				// Login: o tamanho do layout de autenticação do Figma.
				lg: "h-11 px-6 text-base [&_svg]:size-5",
				// Largura fixa dos botões do rodapé de formulário em página.
				wide: "h-9 w-36 px-4",
				icon: "size-9",
				// Botão dentro do campo de 48px do Login ("Mostrar senha").
				"icon-lg": "size-11 [&_svg]:size-5",
			},
		},
		defaultVariants: { variant: "default", size: "default" },
	},
);

type ButtonProps = ComponentProps<"button"> &
	VariantProps<typeof buttonVariants> & {
		/** Repassa estilo e props ao filho (ex.: um `<Link>`), padrão Radix Slot. */
		asChild?: boolean;
	};

function Button({
	className,
	variant,
	size,
	asChild = false,
	type,
	...props
}: ButtonProps) {
	const Component = asChild ? Slot : "button";
	return (
		<Component
			data-slot="button"
			// Sem `type`, um botão dentro de <form> vira submit sem querer.
			type={asChild ? type : (type ?? "button")}
			className={cn(buttonVariants({ variant, size }), className)}
			{...props}
		/>
	);
}

export { Button, buttonVariants };
