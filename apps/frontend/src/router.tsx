import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import { createQueryClient } from "#/api/query-client";
import { NotFound, RouteError } from "#/components/RouteFeedback";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
	// O QueryClient vai no contexto do router para que as guardas (beforeLoad)
	// usem o mesmo cache que os componentes.
	const queryClient = createQueryClient();

	const router = createTanStackRouter({
		routeTree,
		context: { queryClient },
		scrollRestoration: true,
		defaultPreload: "intent",
		defaultPreloadStaleTime: 0,
		defaultNotFoundComponent: NotFound,
		defaultErrorComponent: RouteError,
	});

	return router;
}

declare module "@tanstack/react-router" {
	interface Register {
		router: ReturnType<typeof getRouter>;
	}
}
