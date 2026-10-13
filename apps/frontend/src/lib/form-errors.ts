import type { FieldPath, FieldValues, UseFormSetError } from "react-hook-form";
import { ApiError, getErrorMessage } from "#/api/errors";

function firstMessage(value: unknown): string | undefined {
	if (typeof value === "string") {
		return value;
	}
	if (Array.isArray(value) && typeof value[0] === "string") {
		return value[0];
	}
	return undefined;
}

/**
 * Erro do backend numa frase só, para um controle que envia sem formulário:
 * as mensagens de `details` de um `VALIDATION`; nos demais, a mensagem do erro.
 */
export function getApiErrorSummary(error: unknown): string {
	if (error instanceof ApiError && error.code === "VALIDATION") {
		const messages = Object.values(error.details)
			.map(firstMessage)
			.filter((message) => message !== undefined);
		if (messages.length > 0) {
			return messages.join(" ");
		}
	}
	return getErrorMessage(error);
}

/**
 * Leva o erro do backend para o formulário (architecture-web.md §12.6):
 * `VALIDATION` distribui `details` pelos campos; chave sem campo correspondente
 * (ex.: `non_field_errors`) e qualquer outro código viram erro geral (`root`).
 */
export function applyApiErrorToForm<TFieldValues extends FieldValues>(
	error: unknown,
	setError: UseFormSetError<TFieldValues>,
	fields: readonly FieldPath<TFieldValues>[],
) {
	if (!(error instanceof ApiError) || error.code !== "VALIDATION") {
		setError("root", { type: "server", message: getErrorMessage(error) });
		return;
	}

	const isField = (key: string): key is FieldPath<TFieldValues> =>
		(fields as readonly string[]).includes(key);
	const generalMessages: string[] = [];
	let fieldErrorCount = 0;

	for (const [key, value] of Object.entries(error.details)) {
		const message = firstMessage(value);
		if (!message) {
			continue;
		}
		if (isField(key)) {
			setError(key, { type: "server", message });
			fieldErrorCount += 1;
		} else {
			generalMessages.push(message);
		}
	}

	if (generalMessages.length > 0 || fieldErrorCount === 0) {
		setError("root", {
			type: "server",
			message: generalMessages.join(" ") || error.message,
		});
	}
}
