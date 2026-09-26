import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Modo SPA: o token vive em localStorage (inexistente no servidor) e o build
// precisa ser artefato estático (architecture-web.md §12.1). O próprio plugin
// pré-renderiza o shell em dist/client/_shell.html — sem Nitro, sem runtime.
const config = defineConfig({
	resolve: { tsconfigPaths: true },
	plugins: [
		devtools(),
		tailwindcss(),
		tanstackStart({ spa: { enabled: true } }),
		viteReact(),
	],
});

export default config;
