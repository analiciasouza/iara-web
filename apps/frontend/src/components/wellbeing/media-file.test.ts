import { describe, expect, it } from "vitest";
import {
	checkMediaFile,
	checkMediaFileOfKind,
	coverFileError,
	mediaFileName,
	mediaKindFromMimeType,
	UNSUPPORTED_FILE_MESSAGE,
} from "./media-file";

const MB = 1024 * 1024;

function fileOfSize(type: string, size: number) {
	const file = new File(["x"], "arquivo", { type });
	Object.defineProperty(file, "size", { value: size });
	return file;
}

describe("mediaKindFromMimeType", () => {
	it.each([
		["image/png", "IMAGE"],
		["image/jpeg", "IMAGE"],
		["application/pdf", "PDF"],
		["video/mp4", "VIDEO"],
	])("%s vira %s", (mimeType, kind) => {
		expect(mediaKindFromMimeType(mimeType)).toBe(kind);
	});

	it.each(["text/plain", "application/zip", ""])("recusa %j", (mimeType) => {
		expect(mediaKindFromMimeType(mimeType)).toBeNull();
	});
});

describe("mediaFileName", () => {
	it("usa o último segmento da URL, decodificado", () => {
		expect(
			mediaFileName(
				"http://api.test/media/wellbeing/2026/03/guia%20do%20sono.pdf",
			),
		).toBe("guia do sono.pdf");
	});

	it("ignora a assinatura e o fragmento da URL", () => {
		expect(
			mediaFileName("https://cdn.test/wellbeing/quarto.png?X-Sig=a/b#topo"),
		).toBe("quarto.png");
	});

	it("aceita URL relativa", () => {
		expect(mediaFileName("/media/wellbeing/alongamento.mp4")).toBe(
			"alongamento.mp4",
		);
	});

	it("mantém o nome como veio quando ele não é decodificável", () => {
		expect(mediaFileName("http://api.test/media/100%.pdf")).toBe("100%.pdf");
	});
});

describe("checkMediaFile", () => {
	it("deduz o kind do arquivo dentro do limite", () => {
		expect(checkMediaFile(fileOfSize("video/mp4", 500 * MB))).toEqual({
			ok: true,
			kind: "VIDEO",
		});
	});

	it("recusa o tipo que o backend não aceita", () => {
		expect(checkMediaFile(fileOfSize("text/plain", 1))).toEqual({
			ok: false,
			error: UNSUPPORTED_FILE_MESSAGE,
		});
	});

	it("recusa acima do limite do tipo", () => {
		expect(checkMediaFile(fileOfSize("application/pdf", 50 * MB + 1))).toEqual({
			ok: false,
			error: "O PDF deve ter no máximo 50 MB.",
		});
	});
});

describe("coverFileError", () => {
	it.each(["image/jpeg", "image/png", "image/webp"])("aceita %s", (type) => {
		expect(coverFileError(fileOfSize(type, 5 * MB))).toBeNull();
	});

	it("recusa outro tipo de imagem", () => {
		expect(coverFileError(fileOfSize("image/gif", 1))).toBe(
			"A capa deve ser uma imagem JPEG, PNG ou WebP.",
		);
	});

	it("recusa acima de 5 MB", () => {
		expect(coverFileError(fileOfSize("image/png", 5 * MB + 1))).toBe(
			"A capa deve ter no máximo 5 MB.",
		);
	});
});

describe("checkMediaFileOfKind", () => {
	it("aceita o arquivo do tipo escolhido", () => {
		expect(
			checkMediaFileOfKind(fileOfSize("application/pdf", MB), "PDF"),
		).toEqual({ ok: true, kind: "PDF" });
	});

	it.each([
		["image/png", "PDF", "O arquivo não é um PDF."],
		["application/pdf", "IMAGE", "O arquivo não é uma imagem."],
		["image/png", "VIDEO", "O arquivo não é um vídeo."],
	] as const)("recusa %s no tipo %s", (mimeType, kind, error) => {
		expect(checkMediaFileOfKind(fileOfSize(mimeType, MB), kind)).toEqual({
			ok: false,
			error,
		});
	});

	it("mantém a recusa de tipo não suportado e de tamanho", () => {
		expect(checkMediaFileOfKind(fileOfSize("text/plain", 1), "PDF")).toEqual({
			ok: false,
			error: UNSUPPORTED_FILE_MESSAGE,
		});
		expect(
			checkMediaFileOfKind(fileOfSize("application/pdf", 50 * MB + 1), "PDF"),
		).toEqual({ ok: false, error: "O PDF deve ter no máximo 50 MB." });
	});
});
