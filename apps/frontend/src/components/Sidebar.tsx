import { useMutation } from "@tanstack/react-query";
import { Link, type LinkProps } from "@tanstack/react-router";
import {
	BarChart3,
	Building2,
	HeartPulse,
	LayoutDashboard,
	LogOut,
	type LucideIcon,
	Settings,
	Users,
} from "lucide-react";
import iaraLogo2x from "#/assets/iara-logo@2x.png";
import iaraLogo3x from "#/assets/iara-logo@3x.png";
import iaraLogo from "#/assets/iara-logo.png";
import { useAuth } from "#/auth/auth-context";
import { Button } from "#/components/ui/button";

type NavItem = {
	label: string;
	to: LinkProps["to"];
	icon: LucideIcon;
	/** `/` casa como prefixo de toda rota; só ele precisa de comparação exata. */
	exact?: boolean;
};

const NAV_ITEMS: NavItem[] = [
	{ label: "Dashboard", to: "/", icon: LayoutDashboard, exact: true },
	{ label: "Relatórios", to: "/reports", icon: BarChart3 },
	{ label: "Professores", to: "/teachers", icon: Users },
	{ label: "Instituições", to: "/institutions", icon: Building2 },
	{ label: "Bem-estar", to: "/wellbeing", icon: HeartPulse },
];

function SidebarLink({ label, to, icon: Icon, exact }: NavItem) {
	return (
		<Link
			to={to}
			activeOptions={{ exact }}
			activeProps={{ className: "bg-primary text-primary-foreground" }}
			inactiveProps={{ className: "text-foreground hover:bg-background" }}
			className="flex h-9 items-center gap-3 rounded-l-full px-4 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50"
		>
			<Icon aria-hidden="true" className="size-4 shrink-0" />
			{label}
		</Link>
	);
}

export default function Sidebar() {
	const { logout } = useAuth();
	// O redirecionamento para /login vem do layout autenticado, que reage ao fim da sessão.
	const logoutMutation = useMutation({ mutationFn: logout });

	return (
		<aside className="sticky top-0 flex h-screen w-50 shrink-0 flex-col overflow-y-auto bg-card">
			<div className="border-b border-border px-6 py-4">
				{/* 112 × 34: o PNG de 138 × 42 reduzido na mesma proporção, a pedido da usuária. */}
				<img
					src={iaraLogo}
					srcSet={`${iaraLogo} 1x, ${iaraLogo2x} 2x, ${iaraLogo3x} 3x`}
					alt="IARA"
					width={112}
					height={34}
				/>
				<p className="mt-1 text-xs text-muted-foreground">Gerenciador WEB</p>
			</div>

			<nav aria-label="Navegação principal" className="flex-1 py-4 pl-4">
				<ul className="flex flex-col gap-1">
					{NAV_ITEMS.map((item) => (
						<li key={item.label}>
							<SidebarLink {...item} />
						</li>
					))}
				</ul>
			</nav>

			<nav
				aria-label="Configurações"
				className="border-t border-border pt-4 pl-4"
			>
				<SidebarLink label="Configurações" to="/settings" icon={Settings} />
			</nav>

			<div className="px-4 py-2">
				<Button
					variant="ghost-destructive"
					className="w-full justify-start px-4 font-normal"
					onClick={() => logoutMutation.mutate()}
					disabled={logoutMutation.isPending}
				>
					<LogOut aria-hidden="true" />
					{logoutMutation.isPending ? "Saindo…" : "Sair"}
				</Button>
			</div>
		</aside>
	);
}
