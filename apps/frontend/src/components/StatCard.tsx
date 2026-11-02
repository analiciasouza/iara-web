import type { LucideIcon } from "lucide-react";
import { useId } from "react";
import { Skeleton } from "#/components/ui/skeleton";

// Borda fina e sombra leve do cartão em docs/design (`border`, `shadow-card`).
const CARD_CLASS =
	"min-w-44 flex-1 rounded-3xl border border-border bg-background p-4 shadow-card";

type StatCardProps = {
	title: string;
	/** Já formatado para exibição. */
	value: string;
	description: string;
	icon: LucideIcon;
	/** `h3` quando o cartão fica dentro de uma seção que já tem `h2`. */
	headingLevel?: "h2" | "h3";
};

export function StatCard({
	title,
	value,
	description,
	icon: Icon,
	headingLevel: Heading = "h2",
}: StatCardProps) {
	const titleId = useId();

	return (
		<article aria-labelledby={titleId} className={CARD_CLASS}>
			<div className="flex items-center justify-between gap-4">
				<Heading id={titleId} className="text-sm font-medium text-foreground">
					{title}
				</Heading>
				<span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-foreground">
					<Icon aria-hidden="true" className="size-4" />
				</span>
			</div>
			<p className="mt-2 text-2xl font-semibold text-foreground">{value}</p>
			<p className="mt-1 text-xs text-foreground">{description}</p>
		</article>
	);
}

/** Mesma caixa e mesmas linhas do `StatCard`, para o layout não pular ao carregar. */
export function StatCardSkeleton() {
	return (
		<div className={CARD_CLASS}>
			<div className="flex items-center justify-between gap-4">
				<Skeleton className="h-5 w-28" />
				<Skeleton className="size-8 rounded-full" />
			</div>
			<Skeleton className="mt-2 h-8 w-20" />
			<Skeleton className="mt-1 h-4 w-36" />
		</div>
	);
}
