import { createFileRoute } from "@tanstack/react-router";
import ContentCard from "#/components/ContentCard";
import PageHeader from "#/components/PageHeader";

export const Route = createFileRoute("/_authenticated/teachers")({
	component: TeachersPage,
});

// Placeholder: tabela e cadastro de professores entram na Fase 3 do frontend.
function TeachersPage() {
	return (
		<>
			<PageHeader
				title="Professores"
				description="Cadastre e gerencie as contas dos professores."
			/>
			<ContentCard>
				<p className="text-base text-foreground">
					A lista de professores aparecerá aqui.
				</p>
			</ContentCard>
		</>
	);
}
