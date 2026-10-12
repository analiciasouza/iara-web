import * as RadioGroupPrimitive from "@radix-ui/react-radio-group";
import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";

// Adaptado do `radio-group` do shadcn/ui, com as opções em linha do design.
// Setas, foco único no grupo e `role="radiogroup"`/`radio` vêm do Radix.

function RadioGroup({
	className,
	...props
}: ComponentProps<typeof RadioGroupPrimitive.Root>) {
	return (
		<RadioGroupPrimitive.Root
			data-slot="radio-group"
			className={cn(
				// Quatro por linha, como no frame; com mais opções, quebram de linha.
				"grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4",
				className,
			)}
			{...props}
		/>
	);
}

function RadioGroupItem({
	className,
	...props
}: ComponentProps<typeof RadioGroupPrimitive.Item>) {
	return (
		<RadioGroupPrimitive.Item
			data-slot="radio-group-item"
			className={cn(
				"flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-full border-2 border-foreground text-foreground outline-none transition-shadow focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",
				className,
			)}
			{...props}
		>
			<RadioGroupPrimitive.Indicator
				data-slot="radio-group-indicator"
				className="size-2.5 rounded-full bg-current"
			/>
		</RadioGroupPrimitive.Item>
	);
}

export { RadioGroup, RadioGroupItem };
