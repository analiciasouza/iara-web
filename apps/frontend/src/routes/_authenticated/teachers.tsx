import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/teachers")({
	component: TeachersPage,
});

// Placeholder: tabela e cadastro de professores entram na Fase 3 do frontend.
function TeachersPage() {
	return (
		<main className="page-wrap px-4 pb-8 pt-14">
			<h1 className="text-3xl font-bold tracking-tight text-[var(--sea-ink)]">
				Professores
			</h1>
		</main>
	);
}
