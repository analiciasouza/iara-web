import { describe, expect, it } from "vitest";
import { createQueryClient } from "#/api/query-client";
import { queryKeys } from "#/api/query-keys";
import { ADMIN_ME, jsonResponse, mockFetch, TEACHER_ME } from "#/test/http";
import {
	ADMIN_ONLY_MESSAGE,
	AdminOnlyError,
	endSession,
	ensureAdminSession,
} from "./session";
import { hasSession, setTokens } from "./storage";

describe("sessão", () => {
	it("endSession limpa tokens e cache", () => {
		const queryClient = createQueryClient();
		queryClient.setQueryData(queryKeys.me, ADMIN_ME);
		setTokens({ access: "a", refresh: "r" });

		endSession(queryClient);

		expect(hasSession()).toBe(false);
		expect(queryClient.getQueryData(queryKeys.me)).toBeUndefined();
	});

	it("ensureAdminSession aceita ADMIN e reaproveita o perfil em cache", async () => {
		setTokens({ access: "a", refresh: "r" });
		const fetchMock = mockFetch(() => jsonResponse(200, ADMIN_ME));
		const queryClient = createQueryClient();

		await expect(ensureAdminSession(queryClient)).resolves.toEqual(ADMIN_ME);
		await expect(ensureAdminSession(queryClient)).resolves.toEqual(ADMIN_ME);

		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(hasSession()).toBe(true);
	});

	it("ensureAdminSession recusa outro papel e encerra a sessão", async () => {
		setTokens({ access: "a", refresh: "r" });
		mockFetch(() => jsonResponse(200, TEACHER_ME));
		const queryClient = createQueryClient();

		const error = await ensureAdminSession(queryClient).catch(
			(caught: unknown) => caught,
		);

		expect(error).toBeInstanceOf(AdminOnlyError);
		expect((error as Error).message).toBe(ADMIN_ONLY_MESSAGE);
		expect(hasSession()).toBe(false);
		expect(queryClient.getQueryData(queryKeys.me)).toBeUndefined();
	});
});
