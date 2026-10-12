// Mesmo texto na coluna "Visibilidade" e no select do formulário.
export const MODULE_PUBLICATION_LABELS = {
	published: "Publicado",
	draft: "Rascunho",
} as const;

export function modulePublicationLabel(isPublished: boolean): string {
	return isPublished
		? MODULE_PUBLICATION_LABELS.published
		: MODULE_PUBLICATION_LABELS.draft;
}
