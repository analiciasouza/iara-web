import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { saveFile } from "#/lib/download";
import { apiClient } from "./client";
import { queryKeys, type ReportFilters } from "./query-keys";
import type { components } from "./types.gen";

export type ReportSummary = components["schemas"]["Summary"];
export type LessonPlanReport = components["schemas"]["LessonPlanReport"];
export type BreakdownRow = components["schemas"]["BreakdownRow"];
export type TeacherUsage = components["schemas"]["TeacherUsage"];

/** `GET /reports/summary/` — os três números do Dashboard. */
export function useReportSummary() {
	return useQuery({
		queryKey: queryKeys.reportSummary,
		queryFn: ({ signal }) =>
			apiClient.get("/api/v1/reports/summary/", { signal }),
	});
}

function toQuery({ startDate, endDate, institution }: ReportFilters) {
	return { start_date: startDate, end_date: endDate, institution };
}

type ReportQueryOptions = {
	/** `false` enquanto o filtro é inválido (ex.: data final antes da inicial). */
	enabled: boolean;
};

/** `GET /reports/lesson-plans/` — totais, tempo médio e recortes do período. */
export function useLessonPlanReport(
	filters: ReportFilters,
	{ enabled }: ReportQueryOptions,
) {
	return useQuery({
		queryKey: queryKeys.lessonPlanReport(filters),
		queryFn: ({ signal }) =>
			apiClient.get("/api/v1/reports/lesson-plans/", {
				query: toQuery(filters),
				signal,
			}),
		enabled,
		placeholderData: keepPreviousData,
	});
}

type TeacherUsageParams = ReportFilters & { page: number; pageSize: number };

/** `GET /reports/teachers/` — uma página do uso por professor. */
export function useTeacherUsageReport(
	params: TeacherUsageParams,
	{ enabled }: ReportQueryOptions,
) {
	const { page, pageSize, ...filters } = params;
	return useQuery({
		queryKey: queryKeys.teacherUsageReport(params),
		queryFn: ({ signal }) =>
			apiClient.get("/api/v1/reports/teachers/", {
				query: { ...toQuery(filters), page, page_size: pageSize },
				signal,
			}),
		enabled,
		placeholderData: keepPreviousData,
	});
}

const EXPORT_PATHS = {
	lessonPlans: "/api/v1/reports/lesson-plans/export/",
	teachers: "/api/v1/reports/teachers/export/",
} as const;

// Usados só se o navegador não expuser o nome que o backend mandou.
const FALLBACK_FILENAMES = {
	lessonPlans: "relatorio-planos.csv",
	teachers: "relatorio-professores.csv",
} as const;

export type ReportExport = keyof typeof EXPORT_PATHS;

/** Baixa o CSV de um relatório com os filtros da tela. Não lê nem muda cache. */
export function useExportReport(report: ReportExport) {
	return useMutation({
		mutationFn: async (filters: ReportFilters) => {
			const { blob, filename } = await apiClient.download(
				EXPORT_PATHS[report],
				"text/csv",
				{ query: toQuery(filters) },
			);
			saveFile(blob, filename ?? FALLBACK_FILENAMES[report]);
		},
	});
}
