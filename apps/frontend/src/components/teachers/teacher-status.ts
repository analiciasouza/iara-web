// Mesmo texto na coluna "Status" e no select de edição.
export const TEACHER_STATUS_LABELS = {
	active: "Ativo",
	inactive: "Inativo",
} as const;

export function teacherStatusLabel(isActive: boolean): string {
	return isActive
		? TEACHER_STATUS_LABELS.active
		: TEACHER_STATUS_LABELS.inactive;
}
