import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";

// A primeira renderização do app num arquivo de teste inclui carregar os
// módulos: o 1s padrão dos `findBy*` não basta com a bateria em paralelo.
configure({ asyncUtilTimeout: 10000 });

// O Select do Radix usa APIs de ponteiro, rolagem e medida que o jsdom não implementa.
Element.prototype.hasPointerCapture = () => false;
Element.prototype.setPointerCapture = () => {};
Element.prototype.releasePointerCapture = () => {};
Element.prototype.scrollIntoView = () => {};
// Prévia da capa escolhida antes do envio; o jsdom não cria URL de arquivo.
URL.createObjectURL = (file: Blob) =>
	`blob:${file instanceof File ? file.name : "arquivo"}`;
URL.revokeObjectURL = () => {};
globalThis.ResizeObserver = class {
	observe() {}
	unobserve() {}
	disconnect() {}
};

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
