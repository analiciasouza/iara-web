import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/")({
	component: DashboardPage,
});

// Placeholder: os números de /reports/summary/ entram na Fase 2 do frontend.
function DashboardPage() {
	return (
		<main className="page-wrap px-4 pb-8 pt-14">
			<h1 className="text-3xl font-bold tracking-tight text-[var(--sea-ink)]">
				Dashboard
			</h1>
			<p className="mt-3 text-[var(--sea-ink-soft)]">
				Os indicadores do painel aparecerão aqui.
			</p>
		</main>
	);
}
