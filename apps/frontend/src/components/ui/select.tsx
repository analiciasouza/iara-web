import * as SelectPrimitive from "@radix-ui/react-select";
import { cva, type VariantProps } from "class-variance-authority";
import { Check, ChevronDown } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";

// Adaptado do `select` do shadcn/ui. Teclado, foco e `role="combobox"`/`listbox`
// vêm do Radix.

const Select = SelectPrimitive.Root;
const SelectValue = SelectPrimitive.Value;

// Pílula preenchida do select "Visibilidade" do formulário de conteúdo.
const FILLED_TRIGGER =
	"h-9 max-w-85.75 rounded-2xl px-4 text-sm font-semibold shadow-select-filled focus-visible:ring-ring/50 aria-invalid:ring-3 aria-invalid:ring-destructive/40";

const selectTriggerVariants = cva(
	"flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 outline-none transition-[color,box-shadow] focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50 [&>span]:truncate",
	{
		variants: {
			variant: {
				// Mesma caixa "lavanda" do Input.
				field:
					"h-10 rounded-xl border border-input bg-background px-3 py-2 text-sm text-foreground shadow-field focus-visible:border-ring focus-visible:ring-ring/40 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-placeholder:text-muted-foreground",
				"filled-secondary": `${FILLED_TRIGGER} bg-secondary text-secondary-foreground`,
				// No Figma o texto sobre o verde é `surface`, o token `background`.
				"filled-primary": `${FILLED_TRIGGER} bg-primary text-background`,
			},
		},
		defaultVariants: { variant: "field" },
	},
);

type SelectTriggerProps = ComponentProps<typeof SelectPrimitive.Trigger> &
	VariantProps<typeof selectTriggerVariants>;

function SelectTrigger({
	className,
	variant,
	children,
	...props
}: SelectTriggerProps) {
	return (
		<SelectPrimitive.Trigger
			data-slot="select-trigger"
			className={cn(selectTriggerVariants({ variant }), className)}
			{...props}
		>
			{children}
			<SelectPrimitive.Icon asChild>
				<ChevronDown aria-hidden="true" className="size-5 shrink-0" />
			</SelectPrimitive.Icon>
		</SelectPrimitive.Trigger>
	);
}

function SelectContent({
	className,
	children,
	...props
}: ComponentProps<typeof SelectPrimitive.Content>) {
	return (
		<SelectPrimitive.Portal>
			<SelectPrimitive.Content
				data-slot="select-content"
				className={cn(
					"z-50 max-h-80 overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-md",
					className,
				)}
				{...props}
			>
				<SelectPrimitive.Viewport className="p-1">
					{children}
				</SelectPrimitive.Viewport>
			</SelectPrimitive.Content>
		</SelectPrimitive.Portal>
	);
}

function SelectItem({
	className,
	children,
	...props
}: ComponentProps<typeof SelectPrimitive.Item>) {
	return (
		<SelectPrimitive.Item
			data-slot="select-item"
			className={cn(
				// O item em foco é o destacado: o fundo substitui o outline.
				"relative flex min-h-11 w-full cursor-pointer items-center rounded-lg py-2 pr-3 pl-9 text-base outline-none select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-background",
				className,
			)}
			{...props}
		>
			<span className="absolute left-3 flex size-4 items-center justify-center">
				<SelectPrimitive.ItemIndicator>
					<Check aria-hidden="true" className="size-4" />
				</SelectPrimitive.ItemIndicator>
			</span>
			<SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
		</SelectPrimitive.Item>
	);
}

export { Select, SelectContent, SelectItem, SelectTrigger, SelectValue };
