import {
	CircleAlert,
	CircleCheck,
	FileText,
	ThumbsUp,
	Timer,
	TrendingUp,
} from "lucide-react";
import { useId } from "react";
import { getErrorMessage } from "#/api/errors";
import type { ReportFilters } from "#/api/query-keys";
import { useLessonPlanReport } from "#/api/reports";
import ErrorState from "#/components/ErrorState";
import { StatCard, StatCardSkeleton } from "#/components/StatCard";
import { formatDuration, formatInteger, formatPercentage } from "#/lib/format";
import ApprovalTable from "./ApprovalTable";
import BreakdownTable from "./BreakdownTable";
import ExportButton from "./ExportButton";

const STAT_ROW_CLASS = "flex flex-wrap gap-6";
const STAT_SKELETON_KEYS = [
	"total",
	"completed",
	"failed",
	"rate",
	"time",
	"approval",
];

type LessonPlanReportSectionProps = {
	filters: ReportFilters;
	/** Filtro inválido: nada é buscado nem exportado até corrigir. */
	isFilterValid: boolean;
};

/** Relatório de planos de aula: números do período e recortes por disciplina e série. */
export default function LessonPlanReportSection({
	filters,
	isFilterValid,
}: LessonPlanReportSectionProps) {
	const titleId = useId();
	const report = useLessonPlanReport(filters, { enabled: isFilterValid });

	return (
		<section aria-labelledby={titleId} className="grid gap-6">
			<div className="flex flex-wrap items-start justify-between gap-4">
				<h2 id={titleId} className="text-2xl font-normal text-foreground">
					Planos de aula
				</h2>
				<ExportButton
					report="lessonPlans"
					label="planos de aula"
					filters={filters}
					disabled={!isFilterValid}
				/>
			</div>
			<LessonPlanReportBody report={report} isFilterValid={isFilterValid} />
		</section>
	);
}

function LessonPlanReportBody({
	report,
	isFilterValid,
}: {
	report: ReturnType<typeof useLessonPlanReport>;
	isFilterValid: boolean;
}) {
	if (!isFilterValid) {
		return (
			<p className="text-base text-foreground">
				Corrija o período para ver o relatório.
			</p>
		);
	}

	if (report.isPending) {
		return (
			<div className={STAT_ROW_CLASS}>
				<output className="sr-only">Carregando relatório de planos…</output>
				{STAT_SKELETON_KEYS.map((key) => (
					<StatCardSkeleton key={key} />
				))}
			</div>
		);
	}

	if (report.isError) {
		return (
			<ErrorState
				message={getErrorMessage(report.error)}
				onRetry={() => void report.refetch()}
			/>
		);
	}

	const data = report.data;
	return (
		<div
			aria-busy={report.isFetching}
			className={report.isFetching ? "grid gap-6 opacity-60" : "grid gap-6"}
		>
			<div className={STAT_ROW_CLASS}>
				<StatCard
					headingLevel="h3"
					title="Planos gerados"
					value={formatInteger(data.total)}
					description={`${formatInteger(data.in_progress)} ainda em geração.`}
					icon={FileText}
				/>
				<StatCard
					headingLevel="h3"
					title="Concluídos"
					value={formatInteger(data.completed)}
					description="Planos entregues ao professor."
					icon={CircleCheck}
				/>
				<StatCard
					headingLevel="h3"
					title="Com erro"
					value={formatInteger(data.failed)}
					description="A IA não conseguiu gerar o plano."
					icon={CircleAlert}
				/>
				<StatCard
					headingLevel="h3"
					title="Taxa de sucesso"
					value={formatPercentage(data.success_rate)}
					description="Concluídos sobre o total do período."
					icon={TrendingUp}
				/>
				<StatCard
					headingLevel="h3"
					title="Tempo médio de geração"
					value={
						data.average_generation_seconds === null
							? "—"
							: formatDuration(data.average_generation_seconds)
					}
					description="Do pedido ao plano pronto, nos concluídos."
					icon={Timer}
				/>
				<StatCard
					headingLevel="h3"
					title="Taxa de aprovação"
					value={
						data.feedback_total === 0
							? "—"
							: formatPercentage(data.approval_rate)
					}
					description={`${formatInteger(data.feedback_positive)} bons e ${formatInteger(data.feedback_negative)} ruins, nas avaliações dos professores.`}
					icon={ThumbsUp}
				/>
			</div>
			<div className="grid gap-8 lg:grid-cols-2">
				<BreakdownTable
					title="Por disciplina"
					label="Disciplina"
					rows={data.by_subject}
				/>
				<BreakdownTable title="Por série" label="Série" rows={data.by_grade} />
			</div>
			<ApprovalTable rows={data.approval_by_version} />
		</div>
	);
}
