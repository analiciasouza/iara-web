import { describe, expect, it } from "vitest";
import { ApiError } from "./errors";
import { createQueryClient } from "./query-client";

describe("createQueryClient", () => {
	const { queries, mutations } = createQueryClient().getDefaultOptions();
	const retry = queries?.retry as (count: number, error: unknown) => boolean;

	it("não repete query que o backend recusou com 4xx", () => {
		expect(retry(0, new ApiError(404, "NOT_FOUND", "Não encontrado."))).toBe(
			false,
		);
	});

	it("repete erro de rede ou 5xx até duas vezes", () => {
		const serverError = new ApiError(500, "INTERNAL_ERROR", "Erro interno.");
		expect(retry(0, serverError)).toBe(true);
		expect(retry(1, new TypeError("Failed to fetch"))).toBe(true);
		expect(retry(2, serverError)).toBe(false);
	});

	it("nunca repete mutação", () => {
		expect(mutations?.retry).toBe(false);
	});
});
