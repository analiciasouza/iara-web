import { TanStackDevtools } from "@tanstack/react-devtools";
import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
	createRootRouteWithContext,
	HeadContent,
	Outlet,
	Scripts,
} from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { AuthProvider } from "#/auth/auth-context";
import Footer from "#/components/Footer";
import appCss from "#/styles.css?url";

export type RouterContext = { queryClient: QueryClient };

export const Route = createRootRouteWithContext<RouterContext>()({
	head: () => ({
		meta: [
			{ charSet: "utf-8" },
			{ name: "viewport", content: "width=device-width, initial-scale=1" },
			{ title: "Painel administrativo — Professores IA" },
		],
		links: [{ rel: "stylesheet", href: appCss }],
		scripts: [{ src: "/theme-init.js" }],
	}),
	shellComponent: RootDocument,
	component: RootLayout,
});

// Shell HTML pré-renderizado no build (modo SPA); o conteúdo das rotas só
// renderiza no browser.
function RootDocument({ children }: { children: React.ReactNode }) {
	return (
		<html lang="pt-BR" suppressHydrationWarning>
			<head>
				<HeadContent />
			</head>
			<body className="font-sans antialiased [overflow-wrap:anywhere] selection:bg-[rgba(79,184,178,0.24)]">
				{children}
				<TanStackDevtools
					config={{ position: "bottom-right" }}
					plugins={[
						{
							name: "Tanstack Router",
							render: <TanStackRouterDevtoolsPanel />,
						},
					]}
				/>
				<Scripts />
			</body>
		</html>
	);
}

// O cabeçalho com navegação fica no layout autenticado (_authenticated.tsx):
// o login não mostra menu de telas que exigem sessão.
function RootLayout() {
	const { queryClient } = Route.useRouteContext();

	return (
		<QueryClientProvider client={queryClient}>
			<AuthProvider>
				<Outlet />
				<Footer />
			</AuthProvider>
		</QueryClientProvider>
	);
}
