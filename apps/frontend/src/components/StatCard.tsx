import type { LucideIcon } from "lucide-react";
import { useId } from "react";
import { Skeleton } from "#/components/ui/skeleton";

const CARD_CLASS = "min-w-56 flex-1 rounded-3xl bg-background p-6 shadow-sm";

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
				<Heading id={titleId} className="text-base font-medium text-foreground">
					{title}
				</Heading>
				<span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-foreground">
					<Icon aria-hidden="true" className="size-5" />
				</span>
			</div>
			<p className="mt-4 text-4xl font-semibold text-foreground">{value}</p>
			<p className="mt-2 text-sm text-foreground">{description}</p>
		</article>
	);
}

/** Mesma caixa e mesmas linhas do `StatCard`, para o layout não pular ao carregar. */
export function StatCardSkeleton() {
	return (
		<div className={CARD_CLASS}>
			<div className="flex items-center justify-between gap-4">
				<Skeleton className="h-6 w-32" />
				<Skeleton className="size-10 rounded-full" />
			</div>
			<Skeleton className="mt-4 h-10 w-24" />
			<Skeleton className="mt-2 h-5 w-40" />
		</div>
	);
}
