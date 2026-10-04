// Única fonte de chaves do TanStack Query (architecture-web.md §12.4). Chave com
// parâmetro deriva da base — `[...queryKeys.teachers, { page }]` — para que
// invalidar a base invalide todas as variações.
export const queryKeys = {
	me: ["auth", "me"] as const,
	teachers: ["teachers"] as const,
	wellbeingModules: ["wellbeing", "modules"] as const,
	reportSummary: ["reports", "summary"] as const,
};
