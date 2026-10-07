import type { ReactNode } from "react";
import AppFooter from "./AppFooter";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";

/** Estrutura das telas internas: menu lateral, barra superior, conteúdo e rodapé. */
export default function AdminLayout({ children }: { children: ReactNode }) {
	return (
		<div className="flex min-h-screen bg-background">
			<Sidebar />
			{/* min-w-0: sem ele a coluna cresce com o conteúdo e a página rola na horizontal. */}
			<div className="flex min-w-0 flex-1 flex-col">
				<Topbar />
				<main className="flex flex-1 flex-col">{children}</main>
				<AppFooter />
			</div>
		</div>
	);
}
