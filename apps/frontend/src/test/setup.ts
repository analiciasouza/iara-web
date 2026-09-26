import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";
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
	window.localStorage.clear();
	const root = document.documentElement;
	root.className = "";
	root.removeAttribute("data-theme");
	root.removeAttribute("style");
});
