import {
	createFileRoute,
	Outlet,
	redirect,
	useNavigate,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "#/auth/auth-context";
import { AdminOnlyError, ensureAdminSession } from "#/auth/session";
import { hasSession } from "#/auth/storage";
import AdminLayout from "#/components/AdminLayout";

// Layout sem segmento de URL: toda tela do painel além do login fica abaixo
// dele e herda a guarda de sessão + papel ADMIN.
export const Route = createFileRoute("/_authenticated")({
	beforeLoad: async ({ context }) => {
		if (!hasSession()) {
			throw redirect({ to: "/login" });
		}
		try {
			await ensureAdminSession(context.queryClient);
		} catch (error) {
			if (error instanceof AdminOnlyError) {
				throw redirect({ to: "/login", search: { reason: "forbidden" } });
			}
			// Refresh recusado enquanto buscava /auth/me/: a sessão já foi limpa.
			if (!hasSession()) {
				throw redirect({ to: "/login" });
			}
			throw error;
		}
	},
	component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
	const { isAuthenticated } = useAuth();
	const navigate = useNavigate();

	// Sessão encerrada com a tela aberta — sair, refresh recusado, logout em
	// outra aba — volta para o login.
	useEffect(() => {
		if (!isAuthenticated) {
			void navigate({ to: "/login" });
		}
	}, [isAuthenticated, navigate]);

	return (
		<AdminLayout>
			<Outlet />
		</AdminLayout>
	);
}
