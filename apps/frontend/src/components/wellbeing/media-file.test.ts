import { describe, expect, it } from "vitest";
import { mediaFileName, mediaKindFromMimeType } from "./media-file";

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
