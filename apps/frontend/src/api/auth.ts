import { queryOptions, useQuery } from "@tanstack/react-query";
import { getRefreshToken, type TokenPair } from "#/auth/storage";
import { apiClient } from "./client";
import { queryKeys } from "./query-keys";
import type { components } from "./types.gen";

export type Me = components["schemas"]["Me"];
export type Credentials = Pick<
	components["schemas"]["TokenObtainPair"],
	"email" | "password"
>;

/** `POST /auth/token/` — público: 401 aqui é credencial errada, não access vencido. */
export async function obtainTokenPair(
	credentials: Credentials,
): Promise<TokenPair> {
	const pair = await apiClient.post("/api/v1/auth/token/", {
		body: credentials,
		auth: false,
	});
	return { access: pair.access, refresh: pair.refresh };
}

/** `POST /auth/logout/` — coloca o refresh na blacklist do backend. */
export function revokeRefreshToken(): Promise<undefined> {
	return apiClient.post("/api/v1/auth/logout/", {
		// Lido no envio: se o access venceu, o client renova o par antes de
		// reenviar e, com rotação, o refresh antigo já está na blacklist.
		body: () => ({ refresh: getRefreshToken() ?? "" }),
	});
}

export function meQueryOptions() {
	return queryOptions({
		queryKey: queryKeys.me,
		queryFn: ({ signal }) => apiClient.get("/api/v1/auth/me/", { signal }),
		// O perfil só muda num novo login, e o cache é limpo ao encerrar a sessão.
		staleTime: Number.POSITIVE_INFINITY,
	});
}

/** `GET /auth/me/` — perfil do usuário autenticado. */
export function useMe() {
	return useQuery(meQueryOptions());
}
