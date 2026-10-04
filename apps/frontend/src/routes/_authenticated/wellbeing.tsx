import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/wellbeing")({
	component: WellbeingPage,
});

// Placeholder: módulos de bem-estar e upload de mídia entram na Fase 4 do frontend.
function WellbeingPage() {
	return (
		<main className="page-wrap px-4 pb-8 pt-14">
			<h1 className="text-3xl font-bold tracking-tight text-[var(--sea-ink)]">
				Bem-estar
			</h1>
		</main>
	);
}
