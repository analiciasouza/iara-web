import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useMe } from "#/api/auth";
import { useAuth } from "#/auth/auth-context";
import { Button } from "#/components/ui/button";
import ThemeToggle from "./ThemeToggle";

const NAV_LINK_CLASS = "nav-link text-sm font-semibold";

export default function AppHeader() {
	const { logout } = useAuth();
	const { data: me } = useMe();
	// O redirecionamento para /login vem do layout autenticado, que reage ao fim da sessão.
	const logoutMutation = useMutation({ mutationFn: logout });

	return (
		<header className="sticky top-0 z-50 border-b border-[var(--line)] bg-[var(--header-bg)] px-4 backdrop-blur-lg">
			<div className="page-wrap flex flex-wrap items-center gap-x-6 gap-y-3 py-3 sm:py-4">
				<Link
					to="/"
					className="inline-flex items-center gap-2 rounded-full border border-[var(--chip-line)] bg-[var(--chip-bg)] px-3 py-1.5 text-sm font-semibold tracking-tight text-[var(--sea-ink)] no-underline sm:px-4 sm:py-2"
				>
					<span className="h-2 w-2 rounded-full bg-[linear-gradient(90deg,#56c6be,#7ed3bf)]" />
					Professores IA
				</Link>

				<nav aria-label="Navegação principal">
					<ul className="m-0 flex list-none items-center gap-5 p-0">
						<li>
							<Link
								to="/"
								activeOptions={{ exact: true }}
								activeProps={{ className: "is-active" }}
								className={NAV_LINK_CLASS}
							>
								Dashboard
							</Link>
						</li>
						<li>
							<Link
								to="/teachers"
								activeProps={{ className: "is-active" }}
								className={NAV_LINK_CLASS}
							>
								Professores
							</Link>
						</li>
						<li>
							<Link
								to="/wellbeing"
								activeProps={{ className: "is-active" }}
								className={NAV_LINK_CLASS}
							>
								Bem-estar
							</Link>
						</li>
					</ul>
				</nav>

				<div className="ml-auto flex items-center gap-3">
					{me && (
						<span className="hidden text-sm text-[var(--sea-ink-soft)] sm:inline">
							{me.name}
						</span>
					)}
					<ThemeToggle />
					<Button
						variant="outline"
						size="sm"
						onClick={() => logoutMutation.mutate()}
						disabled={logoutMutation.isPending}
					>
						{logoutMutation.isPending ? "Saindo…" : "Sair"}
					</Button>
				</div>
			</div>
		</header>
	);
}
