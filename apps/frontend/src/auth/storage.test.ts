import { describe, expect, it, vi } from "vitest";
import {
	clearTokens,
	getAccessToken,
	getRefreshToken,
	hasSession,
	setTokens,
	subscribe,
} from "./storage";

describe("storage de tokens", () => {
	it("guarda, lê e limpa o par de tokens", () => {
		expect(hasSession()).toBe(false);

		setTokens({ access: "access-1", refresh: "refresh-1" });
		expect(getAccessToken()).toBe("access-1");
		expect(getRefreshToken()).toBe("refresh-1");
		expect(hasSession()).toBe(true);

		clearTokens();
		expect(getAccessToken()).toBeNull();
		expect(getRefreshToken()).toBeNull();
		expect(hasSession()).toBe(false);
	});

	it("avisa os inscritos a cada mudança até cancelarem a inscrição", () => {
		const listener = vi.fn();
		const unsubscribe = subscribe(listener);

		setTokens({ access: "a", refresh: "r" });
		clearTokens();
		expect(listener).toHaveBeenCalledTimes(2);

		unsubscribe();
		setTokens({ access: "a", refresh: "r" });
		expect(listener).toHaveBeenCalledTimes(2);
	});

	it("reage à sessão alterada em outra aba e ignora outras chaves", () => {
		const listener = vi.fn();
		const unsubscribe = subscribe(listener);

		window.dispatchEvent(new StorageEvent("storage", { key: "theme" }));
		expect(listener).not.toHaveBeenCalled();

		window.dispatchEvent(
			new StorageEvent("storage", { key: "professores-ia:access" }),
		);
		window.dispatchEvent(new StorageEvent("storage", { key: null }));
		expect(listener).toHaveBeenCalledTimes(2);

		unsubscribe();
		window.dispatchEvent(new StorageEvent("storage", { key: null }));
		expect(listener).toHaveBeenCalledTimes(2);
	});

	it("mantém a escuta de outras abas enquanto houver algum inscrito", () => {
		const first = vi.fn();
		const second = vi.fn();
		const unsubscribeFirst = subscribe(first);
		const unsubscribeSecond = subscribe(second);

		unsubscribeFirst();
		window.dispatchEvent(new StorageEvent("storage", { key: null }));

		expect(first).not.toHaveBeenCalled();
		expect(second).toHaveBeenCalledTimes(1);
		unsubscribeSecond();
	});
});
