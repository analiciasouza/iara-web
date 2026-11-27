import { describe, expect, it } from "vitest";
import { cn } from "./utils";

describe("cn", () => {
	it("junta classes condicionais e a última classe do Tailwind vence o conflito", () => {
		const hidden = false;
		expect(cn("px-2 text-sm", hidden && "hidden", "px-4")).toBe("text-sm px-4");
	});

	it("reconhece as escalas próprias do tema como tamanho e sombra, não como cor", () => {
		expect(cn("text-field text-foreground")).toBe("text-field text-foreground");
		expect(cn("text-base text-field")).toBe("text-field");
		expect(cn("text-auth-title text-foreground")).toBe(
			"text-auth-title text-foreground",
		);
		expect(cn("shadow-field shadow-select-filled")).toBe(
			"shadow-select-filled",
		);
	});
});
