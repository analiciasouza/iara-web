import { RouterProvider } from "@tanstack/react-router";
import { render } from "@testing-library/react";
import { getRouter } from "#/router";

/** Renderiza o app inteiro (shell + rotas) a partir de `path`. */
export function renderApp(path: string) {
	window.history.replaceState(null, "", path);
	const router = getRouter();
	// O shell renderiza <html>, então o container é o próprio document.
	render(<RouterProvider router={router} />, { container: document });
	return router;
}
