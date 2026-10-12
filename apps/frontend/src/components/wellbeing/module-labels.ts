import type { WellbeingMedia, WellbeingMediaKind } from "#/api/wellbeing";

// Mesmo texto na coluna "Publicação" e no select do formulário.
export const MODULE_PUBLICATION_LABELS = {
	published: "Publicado",
	draft: "Rascunho",
} as const;

export function modulePublicationLabel(isPublished: boolean): string {
	return isPublished
		? MODULE_PUBLICATION_LABELS.published
		: MODULE_PUBLICATION_LABELS.draft;
}

// Mesmos rótulos do backend (`MediaKind`), no select "Tipo" e na lista de anexos.
export const MEDIA_KIND_LABELS: Record<WellbeingMediaKind, string> = {
	IMAGE: "Imagem",
	PDF: "PDF",
	VIDEO: "Vídeo",
};

/** Nome do anexo na tela: a legenda, ou o tipo quando ela não foi informada. */
export function mediaDisplayName(media: WellbeingMedia): string {
	return media.caption || MEDIA_KIND_LABELS[media.kind];
}
