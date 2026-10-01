import { ApiError } from "#/api/errors";
import {
	clearTokens,
	getRefreshToken,
	setTokens,
	type TokenPair,
} from "./storage";

export type RequestTokenRefresh = (refreshToken: string) => Promise<TokenPair>;

// Com ROTATE_REFRESH_TOKENS ativo no backend, dois refreshes concorrentes
// deslogam o usuário: o primeiro coloca na blacklist o refresh que o segundo
// usa. Por isso existe no máximo um em voo, e todo 401 espera por ele.
let pendingRefresh: Promise<string | null> | null = null;

/** Refresh em andamento, para segurar chamadas novas até o par ser trocado. */
export function waitForPendingRefresh(): Promise<string | null> | null {
	return pendingRefresh;
}

/**
 * Troca o par de tokens uma única vez, não importa quantos chamadores.
 * Resolve com o access novo, ou `null` quando a sessão não pode ser renovada
 * (sem refresh ou refresh recusado) — nesse caso a sessão é limpa.
 */
export function refreshSession(
	requestRefresh: RequestTokenRefresh,
): Promise<string | null> {
	pendingRefresh ??= runRefresh(requestRefresh).finally(() => {
		pendingRefresh = null;
	});
	return pendingRefresh;
}

async function runRefresh(
	requestRefresh: RequestTokenRefresh,
): Promise<string | null> {
	const refreshToken = getRefreshToken();
	if (!refreshToken) {
		clearTokens();
		return null;
	}

	try {
		const pair = await requestRefresh(refreshToken);
		setTokens(pair);
		return pair.access;
	} catch (error) {
		// Só uma recusa do backend encerra a sessão. Falha de rede ou 5xx não
		// prova que o refresh é inválido: o erro sobe e a próxima chamada tenta de novo.
		if (error instanceof ApiError && error.status < 500) {
			clearTokens();
			return null;
		}
		throw error;
	}
}
