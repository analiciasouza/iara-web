import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Config separada do vite.config.ts: o plugin do TanStack Start monta ambientes
// de build (client/ssr) que não fazem sentido dentro do Vitest.
export default defineConfig({
	resolve: { tsconfigPaths: true },
	plugins: [viteReact()],
	test: {
		environment: "jsdom",
		setupFiles: ["./src/test/setup.ts"],
		// Host fictício: toda chamada HTTP dos testes é interceptada em src/test/http.ts.
		env: { VITE_API_BASE_URL: "http://api.test" },
		include: ["src/**/*.test.{ts,tsx}"],
		// Os testes de rota renderizam o app inteiro; com a bateria completa em
		// paralelo e cobertura ligada, o padrão de 5s estoura em máquina lenta.
		testTimeout: 20000,
		coverage: {
			provider: "v8",
			include: ["src/**/*.{ts,tsx}"],
			exclude: [
				"src/**/*.test.{ts,tsx}",
				"src/test/**",
				"src/routeTree.gen.ts",
				"src/api/types.gen.ts",
			],
			thresholds: {
				lines: 90,
				functions: 90,
				branches: 90,
				statements: 90,
			},
		},
	},
});
