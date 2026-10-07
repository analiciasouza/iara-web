import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";

const buttonVariants = cva(
	"inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full px-6 text-base font-semibold transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-5 [&_svg]:shrink-0",
	{
		variants: {
			variant: {
				default: "bg-primary text-primary-foreground hover:bg-primary/90",
				outline:
					"border border-primary bg-card text-primary hover:bg-background",
				ghost: "text-foreground hover:bg-background",
				"ghost-destructive": "text-destructive hover:bg-destructive/10",
			},
		},
		defaultVariants: { variant: "default" },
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
			className={cn(buttonVariants({ variant }), className)}
			{...props}
		/>
	);
}

export { Button, buttonVariants };
