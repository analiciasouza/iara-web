export default function AppFooter() {
	const year = new Date().getFullYear();

	return (
		<footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-t-3xl bg-background px-6 py-4 text-xs text-foreground">
			{/* Nome em texto até o SVG do logo CESMAC/CITEC ser exportado do Figma. */}
			<p className="font-semibold">CESMAC · CITEC</p>
			<p>&copy; {year} IARA. Todos os direitos reservados.</p>
		</footer>
	);
}
