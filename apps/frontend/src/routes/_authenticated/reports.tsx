import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { z } from "zod";
import { getErrorMessage } from "#/api/errors";
import type { ReportFilters } from "#/api/query-keys";
import { type TeacherUsage, useTeacherUsageReport } from "#/api/reports";
import ContentCard from "#/components/ContentCard";
import DataTable, { createDataTableColumnHelper } from "#/components/DataTable";
import PageHeader from "#/components/PageHeader";
import ExportButton from "#/components/reports/ExportButton";
import LessonPlanReportSection from "#/components/reports/LessonPlanReportSection";
import ReportFiltersForm from "#/components/reports/ReportFiltersForm";
import { formatDate, formatInteger } from "#/lib/format";
import { defaultReportPeriod } from "#/lib/report-period";

// Filtro e página na URL: o relatório sobrevive a recarregar e pode ser
// compartilhado. Valor inválido cai no padrão em vez de quebrar a tela.
const reportsSearchSchema = z.object({
	start: z.iso.date().optional().catch(undefined),
	end: z.iso.date().optional().catch(undefined),
	institution: z.uuid().optional().catch(undefined),
	page: z.number().int().min(1).optional().catch(undefined),
});

export const Route = createFileRoute("/_authenticated/reports")({
	validateSearch: reportsSearchSchema,
	component: ReportsPage,
});

// Mesmo tamanho de página padrão do backend.
const PAGE_SIZE = 20;

const PERIOD_ERROR = "A data final deve ser igual ou posterior à inicial.";

const columnHelper = createDataTableColumnHelper<TeacherUsage>();

const TEACHER_COLUMNS = columnHelper.columns([
	columnHelper.accessor("name", { header: "Professor" }),
	columnHelper.accessor("email", { header: "E-mail" }),
	columnHelper.accessor("institutions", {
		header: "Instituições",
		cell: ({ getValue }) => getValue().join(", ") || "—",
	}),
	columnHelper.accessor("is_active", {
		header: "Status",
		cell: ({ getValue }) => (getValue() ? "Ativo" : "Inativo"),
	}),
	columnHelper.accessor("lesson_plans", {
		header: "Planos no período",
		cell: ({ getValue }) => formatInteger(getValue()),
	}),
	columnHelper.accessor("completed_lesson_plans", {
		header: "Concluídos",
		cell: ({ getValue }) => formatInteger(getValue()),
	}),
	columnHelper.accessor("last_lesson_plan_at", {
		header: "Último plano",
		cell: ({ getValue }) => {
			const value = getValue();
			return value ? formatDate(value) : "Nunca gerou";
		},
	}),
]);

function ReportsPage() {
	const search = Route.useSearch();
	const navigate = Route.useNavigate();
	const page = search.page ?? 1;

	// O padrão é calculado uma vez por montagem: virar o dia com a tela aberta
	// não muda o período sozinho.
	const defaults = useMemo(() => defaultReportPeriod(), []);
	const filters: ReportFilters = {
		startDate: search.start ?? defaults.startDate,
		endDate: search.end ?? defaults.endDate,
		institution: search.institution,
	};
	// `YYYY-MM-DD` compara como texto na mesma ordem das datas.
	const isFilterValid = filters.startDate <= filters.endDate;

	const teachers = useTeacherUsageReport(
		{ ...filters, page, pageSize: PAGE_SIZE },
		{ enabled: isFilterValid },
	);

	const changeFilters = (changes: Partial<ReportFilters>) =>
		void navigate({
			search: (previous) => {
				const next = { ...filters, ...changes };
				return {
					...previous,
					// Campo apagado no seletor de data volta ao padrão.
					start: next.startDate || undefined,
					end: next.endDate || undefined,
					institution: next.institution,
					// Filtro novo começa da primeira página.
					page: undefined,
				};
			},
		});

	return (
		<>
			<PageHeader
				title="Relatórios"
				description="Acompanhe o uso da plataforma por período e instituição."
			/>
			<ContentCard>
				<div className="grid gap-10">
					<ReportFiltersForm
						filters={filters}
						periodError={isFilterValid ? undefined : PERIOD_ERROR}
						onChange={changeFilters}
					/>
					<LessonPlanReportSection
						filters={filters}
						isFilterValid={isFilterValid}
					/>
					<DataTable
						title="Uso por professor"
						action={
							<ExportButton
								report="teachers"
								label="uso por professor"
								filters={filters}
								disabled={!isFilterValid}
							/>
						}
						columns={TEACHER_COLUMNS}
						data={isFilterValid ? teachers.data?.results : []}
						rowCount={isFilterValid ? teachers.data?.count : 0}
						pagination={{ pageIndex: page - 1, pageSize: PAGE_SIZE }}
						onPaginationChange={({ pageIndex }) =>
							void navigate({
								search: (previous) => ({
									...previous,
									// A primeira página não precisa aparecer na URL.
									page: pageIndex === 0 ? undefined : pageIndex + 1,
								}),
							})
						}
						getRowId={(teacher) => teacher.id}
						isPending={isFilterValid && teachers.isPending}
						isUpdating={teachers.isFetching && !teachers.isPending}
						error={
							teachers.isError
								? {
										message: getErrorMessage(teachers.error),
										onRetry: () => void teachers.refetch(),
									}
								: undefined
						}
						loadingLabel="Carregando uso por professor…"
						emptyMessage={
							isFilterValid
								? "Nenhum professor encontrado com esses filtros."
								: "Corrija o período para ver o relatório."
						}
					/>
				</div>
			</ContentCard>
		</>
	);
}
