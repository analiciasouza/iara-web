export const INSTITUTION_STATUS_LABELS = {
	active: "Ativa",
	inactive: "Inativa",
} as const;

export function institutionStatusLabel(isActive: boolean) {
	return isActive
		? INSTITUTION_STATUS_LABELS.active
		: INSTITUTION_STATUS_LABELS.inactive;
}
