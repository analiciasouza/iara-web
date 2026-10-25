import { createFileRoute } from "@tanstack/react-router";
import { FileText, TrendingUp, UserCheck } from "lucide-react";
import { getErrorMessage } from "#/api/errors";
import { useReportSummary } from "#/api/reports";
import AIProvidersSection from "#/components/ai-providers/AIProvidersSection";
import ContentCard from "#/components/ContentCard";
import ErrorState from "#/components/ErrorState";
import PageHeader from "#/components/PageHeader";
import { StatCard, StatCardSkeleton } from "#/components/StatCard";
import { formatInteger, formatPercentage } from "#/lib/format";

export const Route = createFileRoute("/_authenticated/")({
	component: DashboardPage,
});

const STAT_ROW_CLASS = "flex flex-wrap gap-6";
const STAT_SKELETON_KEYS = ["teachers", "plans", "rate"] as const;

function DashboardPage() {
	return (
		<>
			<PageHeader
				title="Dashboard"
				description="Acompanhe os principais indicadores de uso da plataforma."
			/>
			<ContentCard>
				<section aria-label="Indicadores">
					<SummaryStats />
				</section>
				<AIProvidersSection />
			</ContentCard>
		</>
	);
}

// Sem estado vazio: o endpoint sempre devolve os três números.
function SummaryStats() {
	const summary = useReportSummary();

	if (summary.isPending) {
		return (
			<div className={STAT_ROW_CLASS}>
				<output className="sr-only">Carregando indicadores…</output>
				{STAT_SKELETON_KEYS.map((key) => (
					<StatCardSkeleton key={key} />
				))}
			</div>
		);
	}

	if (summary.isError) {
		return (
			<ErrorState
				message={getErrorMessage(summary.error)}
				// Sem dado em cache, a nova tentativa volta ao estado de carregamento.
				onRetry={() => void summary.refetch()}
			/>
		);
	}

	const { active_teachers, lesson_plans_generated, success_rate } =
		summary.data;

	return (
		<div className={STAT_ROW_CLASS}>
			<StatCard
				title="Professores ativos"
				value={formatInteger(active_teachers)}
				description="Contas de professor com acesso ativo."
				icon={UserCheck}
			/>
			<StatCard
				title="Planos de aula gerados"
				value={formatInteger(lesson_plans_generated)}
				description="Total de planos de aula solicitados à IA."
				icon={FileText}
			/>
			<StatCard
				title="Taxa de sucesso"
				value={formatPercentage(success_rate)}
				description="Planos concluídos sobre o total solicitado."
				icon={TrendingUp}
			/>
		</div>
	);
}
