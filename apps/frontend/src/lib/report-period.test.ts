import { describe, expect, it } from "vitest";
import { defaultReportPeriod, toIsoDate } from "./report-period";

describe("toIsoDate", () => {
	it("usa o dia do calendário local, com zero à esquerda", () => {
		expect(toIsoDate(new Date(2026, 2, 5, 23, 30))).toBe("2026-03-05");
	});
});

describe("defaultReportPeriod", () => {
	it("cobre os últimos 30 dias, hoje incluído", () => {
		expect(defaultReportPeriod(new Date(2026, 9, 25, 10))).toEqual({
			startDate: "2026-09-26",
			endDate: "2026-10-25",
		});
	});

	it("atravessa a virada do ano", () => {
		expect(defaultReportPeriod(new Date(2026, 0, 10))).toEqual({
			startDate: "2025-12-12",
			endDate: "2026-01-10",
		});
	});
});
