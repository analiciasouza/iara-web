import { describe, expect, it, vi } from "vitest";
import { ApiError } from "#/api/errors";
import { refreshSession, waitForPendingRefresh } from "./refresh";
import { getAccessToken, getRefreshToken, setTokens } from "./storage";

const NEW_PAIR = { access: "access-2", refresh: "refresh-2" };

describe("refreshSession", () => {
	it("faz um único refresh para vários chamadores simultâneos e grava o par novo", async () => {
		setTokens({ access: "access-1", refresh: "refresh-1" });
		const requestRefresh = vi.fn(async () => NEW_PAIR);

		const results = await Promise.all([
			refreshSession(requestRefresh),
			refreshSession(requestRefresh),
			refreshSession(requestRefresh),
		]);

		expect(requestRefresh).toHaveBeenCalledTimes(1);
		expect(requestRefresh).toHaveBeenCalledWith("refresh-1");
		expect(results).toEqual(["access-2", "access-2", "access-2"]);
		expect(getAccessToken()).toBe("access-2");
		expect(getRefreshToken()).toBe("refresh-2");
	});

	it("expõe o refresh em andamento e o libera ao terminar", async () => {
		setTokens({ access: "access-1", refresh: "refresh-1" });
		expect(waitForPendingRefresh()).toBeNull();

		const pending = refreshSession(async () => NEW_PAIR);
		expect(waitForPendingRefresh()).toBe(pending);

		await pending;
		expect(waitForPendingRefresh()).toBeNull();
	});

	it("encerra a sessão sem chamar o backend quando não há refresh guardado", async () => {
		const requestRefresh = vi.fn(async () => NEW_PAIR);

		await expect(refreshSession(requestRefresh)).resolves.toBeNull();
		expect(requestRefresh).not.toHaveBeenCalled();
	});

	it("encerra a sessão quando o backend recusa o refresh", async () => {
		setTokens({ access: "access-1", refresh: "refresh-1" });

		const result = await refreshSession(async () => {
			throw new ApiError(401, "UNAUTHENTICATED", "Token inválido.");
		});

		expect(result).toBeNull();
		expect(getAccessToken()).toBeNull();
		expect(getRefreshToken()).toBeNull();
	});

	it("mantém a sessão e repassa o erro em falha de rede ou 5xx", async () => {
		setTokens({ access: "access-1", refresh: "refresh-1" });
		const networkError = new TypeError("Failed to fetch");

		await expect(
			refreshSession(async () => {
				throw networkError;
			}),
		).rejects.toBe(networkError);
		await expect(
			refreshSession(async () => {
				throw new ApiError(500, "INTERNAL_ERROR", "Erro interno.");
			}),
		).rejects.toBeInstanceOf(ApiError);

		expect(getRefreshToken()).toBe("refresh-1");
		expect(waitForPendingRefresh()).toBeNull();
	});
});
