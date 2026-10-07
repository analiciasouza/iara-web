import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";

beforeEach(() => {
	// scrollRestoration do router chama scrollTo, que o jsdom não implementa.
	window.scrollTo = () => {};
});

// Sem `globals: true`, a Testing Library não registra o cleanup sozinha.
afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
	window.localStorage.clear();
});
