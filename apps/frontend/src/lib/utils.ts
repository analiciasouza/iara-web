import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

/** Junta classes condicionais e resolve conflitos do Tailwind (padrão shadcn). */
export function cn(...inputs: ClassValue[]): string {
	return twMerge(clsx(inputs));
}
