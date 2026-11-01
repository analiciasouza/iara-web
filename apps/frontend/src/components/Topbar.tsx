import { useMe } from "#/api/auth";

export default function Topbar() {
	const { data: me } = useMe();

	return (
		// Sem o nome "IARA": a logo do menu lateral, ao lado, já identifica o painel.
		<header className="flex h-14 shrink-0 items-center justify-end gap-4 border-b border-border bg-card px-6">
			{me && <p className="truncate text-sm text-foreground">{me.name}</p>}
		</header>
	);
}
