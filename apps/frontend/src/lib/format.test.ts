import { describe, expect, it } from "vitest";
import { formatInteger, formatPercentage } from "./format";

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
