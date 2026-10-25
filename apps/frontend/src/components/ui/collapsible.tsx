import * as CollapsiblePrimitive from "@radix-ui/react-collapsible";
import type { ComponentProps } from "react";

// Adaptado do `collapsible` do shadcn/ui. `aria-expanded` e `aria-controls`
// do gatilho vêm do Radix.

function Collapsible(props: ComponentProps<typeof CollapsiblePrimitive.Root>) {
	return <CollapsiblePrimitive.Root data-slot="collapsible" {...props} />;
}

function CollapsibleTrigger(
	props: ComponentProps<typeof CollapsiblePrimitive.Trigger>,
) {
	return (
		<CollapsiblePrimitive.Trigger data-slot="collapsible-trigger" {...props} />
	);
}

function CollapsibleContent(
	props: ComponentProps<typeof CollapsiblePrimitive.Content>,
) {
	return (
		<CollapsiblePrimitive.Content data-slot="collapsible-content" {...props} />
	);
}

export { Collapsible, CollapsibleContent, CollapsibleTrigger };
