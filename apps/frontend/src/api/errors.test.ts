import { describe, expect, it } from "vitest";
import { ApiError, getErrorMessage, toApiError } from "./errors";

describe("toApiError", () => {
	it("traduz o envelope do backend mantendo code, message e details", () => {
		const error = toApiError(400, {
			error: {
				code: "VALIDATION",
				message: "Dados inválidos.",
				details: { email: ["Campo obrigatório."] },
			},
		});

		expect(error).toBeInstanceOf(ApiError);
		expect(error).toMatchObject({
			status: 400,
			code: "VALIDATION",
			message: "Dados inválidos.",
			details: { email: ["Campo obrigatório."] },
		});
	});

	it("deduz code e mensagem pelo status quando a resposta não tem envelope", () => {
		expect(toApiError(429, "<html>Too many</html>")).toMatchObject({
			code: "RATE_LIMITED",
			message: "Muitas requisições. Tente novamente mais tarde.",
			details: {},
		});
		expect(toApiError(502, undefined)).toMatchObject({
			status: 502,
			code: "INTERNAL_ERROR",
			message: "Erro interno do servidor.",
		});
	});

	it("usa os padrões do status para code desconhecido, mensagem vazia e details inválido", () => {
		const error = toApiError(404, {
			error: { code: "TEAPOT", message: "", details: ["x"] },
		});

		expect(error).toMatchObject({
			code: "NOT_FOUND",
			message: "Recurso não encontrado.",
			details: {},
		});
	});
});

describe("getErrorMessage", () => {
	it("usa a mensagem do backend para ApiError", () => {
		expect(
			getErrorMessage(new ApiError(403, "FORBIDDEN", "Sem permissão.")),
		).toBe("Sem permissão.");
	});

	it("devolve mensagem genérica em pt-BR para erro de rede ou desconhecido", () => {
		expect(getErrorMessage(new TypeError("Failed to fetch"))).toBe(
			"Não foi possível concluir a operação. Verifique sua conexão e tente novamente.",
		);
	});
});
