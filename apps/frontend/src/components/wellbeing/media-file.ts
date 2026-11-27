import type { WellbeingMediaKind } from "#/api/wellbeing";
import { formatFileSize } from "#/lib/format";

export const UNSUPPORTED_FILE_MESSAGE =
	"Tipo de arquivo não suportado. Envie imagem, PDF ou vídeo.";

const MB = 1024 * 1024;

// Espelham `MEDIA_MAX_BYTES` e `COVER_MAX_BYTES` do backend, que é quem decide:
// conferir aqui só evita esperar o envio inteiro para ouvir a recusa.
export const MEDIA_MAX_BYTES: Record<WellbeingMediaKind, number> = {
	IMAGE: 10 * MB,
	PDF: 50 * MB,
	VIDEO: 500 * MB,
};
export const COVER_MAX_BYTES = 5 * MB;
export const COVER_CONTENT_TYPES = ["image/jpeg", "image/png", "image/webp"];

const KIND_LABELS: Record<WellbeingMediaKind, string> = {
	IMAGE: "A imagem",
	PDF: "O PDF",
	VIDEO: "O vídeo",
};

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

type MediaFileCheck =
	| { ok: true; kind: WellbeingMediaKind }
	| { ok: false; error: string };

/** Tipo e tamanho do anexo antes do envio, com a mensagem pt-BR da recusa. */
export function checkMediaFile(file: File): MediaFileCheck {
	const kind = mediaKindFromMimeType(file.type);
	if (!kind) {
		return { ok: false, error: UNSUPPORTED_FILE_MESSAGE };
	}
	const maxBytes = MEDIA_MAX_BYTES[kind];
	if (file.size > maxBytes) {
		return {
			ok: false,
			error: `${KIND_LABELS[kind]} deve ter no máximo ${formatFileSize(maxBytes)}.`,
		};
	}
	return { ok: true, kind };
}

type MediaKindOption = {
	/** Opção do select "Tipo de material". */
	label: string;
	/** Complemento do rótulo da área de envio: "Adicionar PDF". */
	noun: string;
	/** Usado na dica da área de envio: "um ou mais PDFs". */
	plural: string;
	accept: string;
};

export const MEDIA_KIND_OPTIONS: Record<WellbeingMediaKind, MediaKindOption> = {
	PDF: { label: "PDF", noun: "PDF", plural: "PDFs", accept: "application/pdf" },
	IMAGE: {
		label: "Imagem",
		noun: "imagem",
		plural: "imagens",
		accept: "image/*",
	},
	VIDEO: {
		label: "Vídeo",
		noun: "vídeo",
		plural: "vídeos",
		accept: "video/*",
	},
};

const KIND_MISMATCH_MESSAGES: Record<WellbeingMediaKind, string> = {
	IMAGE: "O arquivo não é uma imagem.",
	PDF: "O arquivo não é um PDF.",
	VIDEO: "O arquivo não é um vídeo.",
};

/**
 * Como `checkMediaFile`, exigindo o tipo escolhido em "Tipo de material":
 * soltar arquivo na área ignora o `accept` do seletor.
 */
export function checkMediaFileOfKind(
	file: File,
	expectedKind: WellbeingMediaKind,
): MediaFileCheck {
	const check = checkMediaFile(file);
	if (check.ok && check.kind !== expectedKind) {
		return { ok: false, error: KIND_MISMATCH_MESSAGES[expectedKind] };
	}
	return check;
}

/** Mensagem pt-BR da recusa da capa; `null` quando ela pode ser enviada. */
export function coverFileError(file: File): string | null {
	if (!COVER_CONTENT_TYPES.includes(file.type)) {
		return "A capa deve ser uma imagem JPEG, PNG ou WebP.";
	}
	if (file.size > COVER_MAX_BYTES) {
		return `A capa deve ter no máximo ${formatFileSize(COVER_MAX_BYTES)}.`;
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
