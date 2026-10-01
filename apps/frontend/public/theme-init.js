// Aplica o tema salvo antes da primeira pintura, evitando o "piscar" do tema
// claro. Fica em arquivo estático (e não inline) porque o painel não usa
// dangerouslySetInnerHTML — ver frontend-engineering-guidelines.md, regra 10.
(() => {
	try {
		const stored = window.localStorage.getItem("theme");
		const mode =
			stored === "light" || stored === "dark" || stored === "auto"
				? stored
				: "auto";
		const prefersDark = window.matchMedia(
			"(prefers-color-scheme: dark)",
		).matches;
		const resolved = mode === "auto" ? (prefersDark ? "dark" : "light") : mode;
		const root = document.documentElement;
		root.classList.remove("light", "dark");
		root.classList.add(resolved);
		if (mode === "auto") {
			root.removeAttribute("data-theme");
		} else {
			root.setAttribute("data-theme", mode);
		}
		root.style.colorScheme = resolved;
	} catch {
		// localStorage indisponível (modo privado restrito): segue com o tema padrão.
	}
})();
