import { createFileRoute } from "@tanstack/react-router";
import ContentCard from "#/components/ContentCard";
import PageHeader from "#/components/PageHeader";

export const Route = createFileRoute("/_authenticated/wellbeing")({
	component: WellbeingPage,
});

// Placeholder: módulos de bem-estar e upload de mídia entram na Fase 4 do frontend.
function WellbeingPage() {
	return (
		<>
			<PageHeader
				title="Bem-estar"
				description="Gerencie os módulos de bem-estar disponíveis para os professores."
			/>
			<ContentCard>
				<p className="text-base text-foreground">
					A lista de módulos aparecerá aqui.
				</p>
			</ContentCard>
		</>
	);
}
