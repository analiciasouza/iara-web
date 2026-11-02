import { describe, expect, it } from "vitest";
import {
	formatDate,
	formatDuration,
	formatFileSize,
	formatInteger,
	formatPercentage,
} from "./format";

describe("formatDate", () => {
	it("formata a data ISO da API como dia/mês/ano", () => {
		// Meio-dia UTC: o dia é o mesmo em qualquer fuso em que o teste rodar.
		expect(formatDate("2026-03-05T12:00:00Z")).toBe("05/03/2026");
	});
});

describe("formatInteger", () => {
	it.each([
		[0, "0"],
		[42, "42"],
		[1234, "1.234"],
		[1234567, "1.234.567"],
	])("formata %d como %s", (value, expected) => {
		expect(formatInteger(value)).toBe(expected);
	});
});

describe("formatPercentage", () => {
	it.each([
		[0, "0%"],
		[33.3, "33,3%"],
		[87.5, "87,5%"],
		[100, "100%"],
	])("recebe %d na escala 0–100 e formata como %s", (value, expected) => {
		expect(formatPercentage(value)).toBe(expected);
	});
});

describe("formatDuration", () => {
	it.each([
		[0, "0 s"],
		[8.25, "8,3 s"],
		[59.9, "59,9 s"],
		[60, "1 min"],
		[75, "1 min 15 s"],
		[134.6, "2 min 15 s"],
	])("formata %d segundos como %s", (value, expected) => {
		expect(formatDuration(value)).toBe(expected);
	});
});

describe("formatFileSize", () => {
	it.each([
		[512, "512 B"],
		[1024, "1 KB"],
		[348_160, "340 KB"],
		[2_516_582, "2,4 MB"],
		[10 * 1024 * 1024, "10 MB"],
		[3 * 1024 ** 3, "3 GB"],
		[2 * 1024 ** 4, "2.048 GB"],
	])("%d bytes viram %s", (bytes, label) => {
		expect(formatFileSize(bytes)).toBe(label);
	});
});
