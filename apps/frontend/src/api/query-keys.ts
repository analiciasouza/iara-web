// Única fonte de chaves do TanStack Query (architecture-web.md §12.4). Chave com
// parâmetro deriva da base — `queryKeys.teacherList({ page, pageSize })` — para
// que invalidar a base invalide todas as variações.
const teachers = ["teachers"] as const;

export const queryKeys = {
	me: ["auth", "me"] as const,
	teachers,
	teacherList: (params: { page: number; pageSize: number }) =>
		[...teachers, params] as const,
	institutions: ["institutions"] as const,
	wellbeingModules: ["wellbeing", "modules"] as const,
	reportSummary: ["reports", "summary"] as const,
};
