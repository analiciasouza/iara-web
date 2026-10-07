import type { ReactNode } from "react";

type PageHeaderProps = {
	title: string;
	description: string;
	/** Botão de cadastro da tela, quando houver. */
	action?: ReactNode;
};

// Continua o bloco branco da Topbar: sem margem nem cantos de cima próprios.
export default function PageHeader({
	title,
	description,
	action,
}: PageHeaderProps) {
	return (
		<div className="flex flex-wrap items-end justify-between gap-4 rounded-b-3xl bg-card px-8 py-6">
			<div className="min-w-0">
				<h1 className="text-2xl font-semibold text-foreground">{title}</h1>
				<p className="mt-1 line-clamp-2 text-sm text-foreground">
					{description}
				</p>
			</div>
			{action}
		</div>
	);
}
