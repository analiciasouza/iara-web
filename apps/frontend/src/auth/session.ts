import type { QueryClient } from "@tanstack/react-query";
import { type Me, meQueryOptions } from "#/api/auth";
import { clearTokens } from "./storage";

export const ADMIN_ONLY_MESSAGE =
	"Acesso restrito a administradores. Entre com uma conta de administrador.";

/** Conta válida, mas sem `role` ADMIN — o painel recusa a sessão. */
export class AdminOnlyError extends Error {
	constructor() {
		super(ADMIN_ONLY_MESSAGE);
		this.name = "AdminOnlyError";
	}
}

/**
 * Encerra a sessão local. O cache sai junto para que os dados de um usuário
 * nunca apareçam para o próximo que entrar no mesmo navegador.
 */
export function endSession(queryClient: QueryClient) {
	clearTokens();
	queryClient.clear();
}

/**
 * Garante que o dono da sessão é ADMIN (via `GET /auth/me/`, em cache depois
 * da primeira chamada). Caso contrário, encerra a sessão e lança `AdminOnlyError`.
 * A autorização de verdade é do backend — isto só evita mostrar o painel a quem
 * levaria 403 em todas as telas.
 */
export async function ensureAdminSession(
	queryClient: QueryClient,
): Promise<Me> {
	const me = await queryClient.ensureQueryData(meQueryOptions());
	if (me.role !== "ADMIN") {
		endSession(queryClient);
		throw new AdminOnlyError();
	}
	return me;
}
