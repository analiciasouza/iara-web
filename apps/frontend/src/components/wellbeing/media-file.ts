import type { WellbeingMediaKind } from "#/api/wellbeing";

export const UNSUPPORTED_FILE_MESSAGE =
	"Tipo de arquivo não suportado. Envie imagem, PDF ou vídeo.";

/** `kind` que o backend espera, deduzido do tipo MIME; `null` quando não é aceito. */
export function mediaKindFromMimeType(
	mimeType: string,
): WellbeingMediaKind | null {
	if (mimeType.startsWith("image/")) {
		return "IMAGE";
	}
	if (mimeType === "application/pdf") {
		return "PDF";
	}
	if (mimeType.startsWith("video/")) {
		return "VIDEO";
	}
	return null;
}

/**
 * Nome do arquivo para exibir, a partir da URL que a API devolve em `file`: a
 * API não tem um campo de nome.
 */
export function mediaFileName(fileUrl: string): string {
	// Storage remoto pode assinar a URL com query string.
	const [path] = fileUrl.split(/[?#]/);
	const lastSegment = path.slice(path.lastIndexOf("/") + 1);
	try {
		return decodeURIComponent(lastSegment);
	} catch {
		// "%" solto no nome: mostra como veio em vez de quebrar a lista.
		return lastSegment;
	}
}
