// Única fonte de chaves do TanStack Query (architecture-web.md §12.4). Chave com
// parâmetro deriva da base — `queryKeys.teacherList({ page, pageSize })` — para
// que invalidar a base invalide todas as variações.
const teachers = ["teachers"] as const;
const wellbeingModules = ["wellbeing", "modules"] as const;
const aiProviders = ["ai", "providers"] as const;
const institutions = ["institutions"] as const;
const reports = ["reports"] as const;

export type ReportFilters = {
	startDate: string;
	endDate: string;
	institution?: string;
};

export const queryKeys = {
	me: ["auth", "me"] as const,
	teachers,
	teacherList: (params: { page: number; pageSize: number }) =>
		[...teachers, params] as const,
	institutions,
	institutionList: (params: { page: number; pageSize: number }) =>
		[...institutions, "list", params] as const,
	wellbeingCategories: ["wellbeing", "categories"] as const,
	wellbeingModules,
	wellbeingModuleList: (params: { page: number; pageSize: number }) =>
		[...wellbeingModules, "list", params] as const,
	wellbeingModuleDetail: (id: string) =>
		[...wellbeingModules, "detail", id] as const,
	reportSummary: [...reports, "summary"] as const,
	lessonPlanReport: (filters: ReportFilters) =>
		[...reports, "lesson-plans", filters] as const,
	teacherUsageReport: (
		params: ReportFilters & { page: number; pageSize: number },
	) => [...reports, "teachers", params] as const,
	aiProviders,
	aiProviderList: (params: { page: number; pageSize: number }) =>
		[...aiProviders, "list", params] as const,
	aiProviderModels: (id: string | undefined) =>
		[...aiProviders, "models", id] as const,
};
