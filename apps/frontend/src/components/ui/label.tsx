import * as LabelPrimitive from "@radix-ui/react-label";
import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";

function Label({
	className,
	...props
}: ComponentProps<typeof LabelPrimitive.Root>) {
	return (
		<LabelPrimitive.Root
			data-slot="label"
			className={cn(
				"text-base font-medium leading-none text-foreground select-none data-[error=true]:text-destructive",
				className,
			)}
			{...props}
		/>
	);
}

export { Label };
