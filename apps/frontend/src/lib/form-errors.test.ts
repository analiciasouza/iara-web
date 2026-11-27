import { describe, expect, it, vi } from "vitest";
import { ApiError } from "#/api/errors";
import { applyApiErrorToForm, getApiErrorSummary } from "./form-errors";

type Values = { email: string; password: string };
const FIELDS = ["email", "password"] as const;

function validationError(details: Record<string, unknown>) {
	return new ApiError(400, "VALIDATION", "Dados inválidos.", details);
}

describe("applyApiErrorToForm", () => {
	it("leva cada mensagem de details para o campo correspondente", () => {
		const setError = vi.fn();

		applyApiErrorToForm<Values>(
			validationError({
				email: ["E-mail inválido.", "Outro erro."],
				password: "Senha curta.",
			}),
			setError,
			FIELDS,
		);

		expect(setError).toHaveBeenCalledWith("email", {
			type: "server",
			message: "E-mail inválido.",
		});
		expect(setError).toHaveBeenCalledWith("password", {
			type: "server",
			message: "Senha curta.",
		});
		expect(setError).not.toHaveBeenCalledWith("root", expect.anything());
	});

	it("chave sem campo no formulário vira erro geral", () => {
		const setError = vi.fn();

		applyApiErrorToForm<Values>(
			validationError({
				email: ["E-mail inválido."],
				non_field_errors: ["Conta bloqueada."],
				detail: ["Tente mais tarde."],
			}),
			setError,
			FIELDS,
		);

		expect(setError).toHaveBeenCalledWith("root", {
			type: "server",
			message: "Conta bloqueada. Tente mais tarde.",
		});
	});

	it("usa a mensagem do erro quando details não tem mensagem aproveitável", () => {
		const setError = vi.fn();

		applyApiErrorToForm<Values>(
			validationError({ email: { nested: ["x"] }, password: [] }),
			setError,
			FIELDS,
		);

		expect(setError).toHaveBeenCalledTimes(1);
		expect(setError).toHaveBeenCalledWith("root", {
			type: "server",
			message: "Dados inválidos.",
		});
	});

	it("outros códigos vão para o erro geral com a mensagem do backend", () => {
		const setError = vi.fn();

		applyApiErrorToForm<Values>(
			new ApiError(429, "RATE_LIMITED", "Muitas requisições."),
			setError,
			FIELDS,
		);

		expect(setError).toHaveBeenCalledWith("root", {
			type: "server",
			message: "Muitas requisições.",
		});
	});

	it("erro de rede vira mensagem genérica em pt-BR", () => {
		const setError = vi.fn();

		applyApiErrorToForm<Values>(
			new TypeError("Failed to fetch"),
			setError,
			FIELDS,
		);

		expect(setError).toHaveBeenCalledWith("root", {
			type: "server",
			message:
				"Não foi possível concluir a operação. Verifique sua conexão e tente novamente.",
		});
	});
});

describe("getApiErrorSummary", () => {
	it("junta as mensagens de details de um erro de validação", () => {
		expect(
			getApiErrorSummary(
				validationError({
					file: ["O arquivo enviado está vazio."],
					kind: "Tipo inválido.",
				}),
			),
		).toBe("O arquivo enviado está vazio. Tipo inválido.");
	});

	it("sem mensagem aproveitável em details, usa a mensagem do erro", () => {
		expect(getApiErrorSummary(validationError({ file: [] }))).toBe(
			"Dados inválidos.",
		);
	});

	it("outros códigos e erro de rede usam a mensagem geral", () => {
		expect(
			getApiErrorSummary(
				new ApiError(500, "INTERNAL_ERROR", "Erro interno do servidor."),
			),
		).toBe("Erro interno do servidor.");
		expect(getApiErrorSummary(new TypeError("Failed to fetch"))).toBe(
			"Não foi possível concluir a operação. Verifique sua conexão e tente novamente.",
		);
	});
});
