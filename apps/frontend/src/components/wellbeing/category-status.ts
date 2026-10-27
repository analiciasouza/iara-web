export const CATEGORY_STATUS_LABELS = {
	active: "Ativa",
	inactive: "Inativa",
} as const;

export function categoryStatusLabel(isActive: boolean) {
	return isActive
		? CATEGORY_STATUS_LABELS.active
		: CATEGORY_STATUS_LABELS.inactive;
}
