import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";

// Campo "lavanda" do design: fundo da área de conteúdo, borda clara e sombra
// curta para baixo. O rótulo fica acima, fora do campo.
const fieldBoxClass =
	"w-full min-w-0 border border-input bg-background text-foreground shadow-field outline-none transition-[color,box-shadow] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20";

// `density` e não `size`: `size` já é atributo nativo do `<input>`.
const inputVariants = cva(fieldBoxClass, {
	variants: {
		density: {
			default: "h-10 rounded-xl px-3 py-2 text-sm",
			// Login: o tamanho do layout de autenticação do Figma, com ícone e
			// botão "Mostrar senha" posicionados sobre um campo de 48px.
			comfortable: "h-12 rounded-2xl p-3 text-field",
		},
	},
	defaultVariants: { density: "default" },
});

type InputProps = ComponentProps<"input"> & VariantProps<typeof inputVariants>;

function Input({ className, type, density, ...props }: InputProps) {
	return (
		<input
			type={type}
			data-slot="input"
			className={cn(inputVariants({ density }), className)}
			{...props}
		/>
	);
}

export { fieldBoxClass, Input };
