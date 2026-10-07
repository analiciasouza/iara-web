import type { ReactNode } from "react";

/** Cartão branco da área de conteúdo; dono da margem de página das telas internas. */
export default function ContentCard({ children }: { children: ReactNode }) {
	return (
		<div className="flex-1 p-8">
			<div className="rounded-3xl bg-card p-8 text-card-foreground">
				{children}
			</div>
		</div>
	);
}
