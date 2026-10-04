import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { installMatchMedia, resetMatchMedia } from "./match-media";

beforeEach(() => {
	installMatchMedia();
	// scrollRestoration do router chama scrollTo, que o jsdom não implementa.
	window.scrollTo = () => {};
});

// Sem `globals: true`, a Testing Library não registra o cleanup sozinha.
afterEach(() => {
	cleanup();
	resetMatchMedia();
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
	window.localStorage.clear();
	const root = document.documentElement;
	root.className = "";
	root.removeAttribute("data-theme");
	root.removeAttribute("style");
});
