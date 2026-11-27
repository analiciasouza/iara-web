import { CircleCheck, Pencil } from "lucide-react";
import { type ReactNode, useId } from "react";
import type { AIProvider } from "#/api/ai-providers";
import { Button } from "#/components/ui/button";
import { Skeleton } from "#/components/ui/skeleton";
import ApiKeyMask from "./ApiKeyMask";
import { PROVIDER_TYPE_LABELS } from "./provider-labels";

// Mesma caixa do StatCard: o cartão faz parte da mesma página.
const CARD_CLASS = "rounded-3xl bg-background p-6 shadow-sm";

type ActiveProviderCardProps = {
	/** `undefined`: há provedores cadastrados, mas nenhum ativo. */
	provider: AIProvider | undefined;
	onEdit: (provider: AIProvider) => void;
};

/** Provedor usado na próxima geração de plano de aula. */
export function ActiveProviderCard({
	provider,
	onEdit,
}: ActiveProviderCardProps) {
	const titleId = useId();

	return (
		<article aria-labelledby={titleId} className={CARD_CLASS}>
			<h3 id={titleId} className="text-base font-medium text-foreground">
				Em uso
			</h3>
			{provider ? (
				<div className="mt-4 flex flex-wrap items-start justify-between gap-4">
					<div className="min-w-0">
						<p className="flex items-center gap-2 text-lg font-semibold text-foreground">
							<CircleCheck
								aria-hidden="true"
								className="size-5 shrink-0 text-primary"
							/>
							{provider.name}
						</p>
						<dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-foreground">
							<Detail term="Tipo">
								{PROVIDER_TYPE_LABELS[provider.provider_type]}
							</Detail>
							<Detail term="Modelo">{provider.model}</Detail>
							<Detail term="Chave">
								<ApiKeyMask last4={provider.api_key_last4} />
							</Detail>
						</dl>
					</div>
					<Button
						variant="outline"
						aria-label={`Editar ${provider.name}`}
						onClick={() => onEdit(provider)}
					>
						<Pencil aria-hidden="true" />
						Editar
					</Button>
				</div>
			) : (
				<p className="mt-4 text-base text-foreground">
					Nenhum modelo em uso. Ative um dos modelos abaixo.
				</p>
			)}
		</article>
	);
}

function Detail({ term, children }: { term: string; children: ReactNode }) {
	return (
		<div className="flex gap-1">
			<dt className="text-muted-foreground">{term}:</dt>
			<dd>{children}</dd>
		</div>
	);
}

/** Mesma caixa e mesmas linhas do cartão, para o layout não pular ao carregar. */
export function ActiveProviderCardSkeleton() {
	return (
		<div className={CARD_CLASS}>
			<Skeleton className="h-6 w-20" />
			<Skeleton className="mt-4 h-7 w-48" />
			<Skeleton className="mt-2 h-5 w-80 max-w-full" />
		</div>
	);
}
