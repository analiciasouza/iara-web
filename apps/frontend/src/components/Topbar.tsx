import { useMe } from "#/api/auth";

export default function Topbar() {
	const { data: me } = useMe();

	return (
		<header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-border bg-card px-6">
			<p className="text-lg font-semibold text-foreground">IARA</p>
			{me && <p className="truncate text-sm text-foreground">{me.name}</p>}
		</header>
	);
}
