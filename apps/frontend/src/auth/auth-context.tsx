import { useQueryClient } from "@tanstack/react-query";
import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useMemo,
	useSyncExternalStore,
} from "react";
import {
	type Credentials,
	type Me,
	obtainTokenPair,
	revokeRefreshToken,
} from "#/api/auth";
import { endSession, ensureAdminSession } from "./session";
import { getRefreshToken, hasSession, setTokens, subscribe } from "./storage";

type AuthContextValue = {
	isAuthenticated: boolean;
	/** Autentica e confirma `role` ADMIN; lança `AdminOnlyError` se não for. */
	login: (credentials: Credentials) => Promise<Me>;
	/** Revoga o refresh no backend e encerra a sessão local. */
	logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
	const queryClient = useQueryClient();
	const isAuthenticated = useSyncExternalStore(
		subscribe,
		hasSession,
		() => false,
	);

	// Sessão encerrada fora deste provider (refresh recusado, logout em outra
	// aba) também precisa descartar o cache do usuário anterior.
	useEffect(
		() =>
			subscribe(() => {
				if (!hasSession()) {
					queryClient.clear();
				}
			}),
		[queryClient],
	);

	const value = useMemo<AuthContextValue>(
		() => ({
			isAuthenticated,
			login: async (credentials) => {
				setTokens(await obtainTokenPair(credentials));
				return ensureAdminSession(queryClient);
			},
			logout: async () => {
				try {
					if (getRefreshToken()) {
						await revokeRefreshToken();
					}
				} catch {
					// Falha ao revogar no backend não pode prender o usuário logado:
					// a sessão local é encerrada de qualquer forma.
				} finally {
					endSession(queryClient);
				}
			},
		}),
		[isAuthenticated, queryClient],
	);

	return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
	const context = useContext(AuthContext);
	if (!context) {
		throw new Error("useAuth precisa estar dentro de <AuthProvider>.");
	}
	return context;
}
