import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Escalas declaradas em `@theme` (styles.css): sem isto o merge trataria
// `text-field` como cor e o descartaria ao lado de `text-foreground`.
const twMerge = extendTailwindMerge({
	extend: {
		theme: {
			text: ["field", "auth-title"],
			shadow: ["field", "select-filled", "card"],
		},
	},
});

/** Junta classes condicionais e resolve conflitos do Tailwind (padrão shadcn). */
export function cn(...inputs: ClassValue[]): string {
	return twMerge(clsx(inputs));
}
