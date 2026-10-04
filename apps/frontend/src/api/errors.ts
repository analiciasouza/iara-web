// Códigos do contrato de erro único da API (architecture-web.md §5).
export type ApiErrorCode =
	| "VALIDATION"
	| "UNAUTHENTICATED"
	| "FORBIDDEN"
	| "NOT_FOUND"
	| "RATE_LIMITED"
	| "INTERNAL_ERROR";

export type ApiErrorDetails = Record<string, unknown>;

/** Erro HTTP do backend já traduzido do envelope `{ error: { code, message, details } }`. */
export class ApiError extends Error {
	readonly status: number;
	readonly code: ApiErrorCode;
	readonly details: ApiErrorDetails;

	constructor(
		status: number,
		code: ApiErrorCode,
		message: string,
		details: ApiErrorDetails = {},
	) {
		super(message);
		this.name = "ApiError";
		this.status = status;
		this.code = code;
		this.details = details;
	}
}

const CODE_BY_STATUS: Record<number, ApiErrorCode> = {
	400: "VALIDATION",
	401: "UNAUTHENTICATED",
	403: "FORBIDDEN",
	404: "NOT_FOUND",
	429: "RATE_LIMITED",
};

// Mesmas mensagens padrão do backend (core/exception_handler.py), usadas quando
// a resposta não chega no envelope — ex.: 502 de um proxy na frente da API.
const DEFAULT_MESSAGES: Record<ApiErrorCode, string> = {
	VALIDATION: "Dados inválidos.",
	UNAUTHENTICATED: "Autenticação necessária.",
	FORBIDDEN: "Você não tem permissão para executar esta ação.",
	NOT_FOUND: "Recurso não encontrado.",
	RATE_LIMITED: "Muitas requisições. Tente novamente mais tarde.",
	INTERNAL_ERROR: "Erro interno do servidor.",
};

const API_ERROR_CODES = new Set<string>(Object.keys(DEFAULT_MESSAGES));

function isApiErrorCode(value: unknown): value is ApiErrorCode {
	return typeof value === "string" && API_ERROR_CODES.has(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Converte o corpo de uma resposta de erro (qualquer formato) em `ApiError`. */
export function toApiError(status: number, payload: unknown): ApiError {
	const envelope = isRecord(payload) ? payload.error : undefined;
	const fallbackCode = CODE_BY_STATUS[status] ?? "INTERNAL_ERROR";

	if (!isRecord(envelope)) {
		return new ApiError(status, fallbackCode, DEFAULT_MESSAGES[fallbackCode]);
	}

	const code = isApiErrorCode(envelope.code) ? envelope.code : fallbackCode;
	const message =
		typeof envelope.message === "string" && envelope.message
			? envelope.message
			: DEFAULT_MESSAGES[code];
	const details = isRecord(envelope.details) ? envelope.details : {};
	return new ApiError(status, code, message, details);
}

const UNEXPECTED_ERROR_MESSAGE =
	"Não foi possível concluir a operação. Verifique sua conexão e tente novamente.";

/** Mensagem em pt-BR para exibir ao usuário a partir de qualquer erro capturado. */
export function getErrorMessage(error: unknown): string {
	return error instanceof ApiError ? error.message : UNEXPECTED_ERROR_MESSAGE;
}
