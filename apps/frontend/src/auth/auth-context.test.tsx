import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Me } from "#/api/auth";
import { queryKeys } from "#/api/query-keys";
import {
	ADMIN_ME,
	errorResponse,
	jsonResponse,
	mockFetch,
	requestsTo,
	TEACHER_ME,
} from "#/test/http";
import { createQueryWrapper } from "#/test/query-wrapper";
import { AuthProvider, useAuth } from "./auth-context";
import { AdminOnlyError } from "./session";
import { clearTokens, getRefreshToken, hasSession, setTokens } from "./storage";

const LOGOUT = "POST /api/v1/auth/logout/";

function renderAuth() {
	const { queryClient, Wrapper } = createQueryWrapper();
	function wrapper({ children }: { children: ReactNode }) {
		return (
			<Wrapper>
				<AuthProvider>{children}</AuthProvider>
			</Wrapper>
		);
	}
	return { queryClient, ...renderHook(() => useAuth(), { wrapper }) };
}

function mockLogin(me: Me) {
	return mockFetch(({ route }) =>
		route === "POST /api/v1/auth/token/"
			? jsonResponse(200, { access: "a-1", refresh: "r-1" })
			: jsonResponse(200, me),
	);
}

describe("AuthProvider", () => {
	it("exige estar dentro do provider", () => {
		vi.spyOn(console, "error").mockImplementation(() => {});

		expect(() => renderHook(() => useAuth())).toThrow(
			"useAuth precisa estar dentro de <AuthProvider>.",
		);
	});

	it("login grava o par, confirma ADMIN e marca a sessão como autenticada", async () => {
		mockLogin(ADMIN_ME);
		const { result, queryClient } = renderAuth();
		expect(result.current.isAuthenticated).toBe(false);

		let me: unknown;
		await act(async () => {
			me = await result.current.login({ email: "a@b.com", password: "x" });
		});

		expect(me).toEqual(ADMIN_ME);
		expect(result.current.isAuthenticated).toBe(true);
		expect(getRefreshToken()).toBe("r-1");
		expect(queryClient.getQueryData(queryKeys.me)).toEqual(ADMIN_ME);
	});

	it("login de quem não é ADMIN lança AdminOnlyError e não deixa sessão", async () => {
		mockLogin(TEACHER_ME);
		const { result } = renderAuth();

		await act(async () => {
			await expect(
				result.current.login({ email: "p@b.com", password: "x" }),
			).rejects.toBeInstanceOf(AdminOnlyError);
		});

		expect(result.current.isAuthenticated).toBe(false);
		expect(hasSession()).toBe(false);
	});

	it("logout revoga o refresh no backend, limpa a sessão e o cache", async () => {
		setTokens({ access: "a-1", refresh: "r-1" });
		const fetchMock = mockFetch(() => new Response(null, { status: 204 }));
		const { result, queryClient } = renderAuth();
		queryClient.setQueryData(queryKeys.me, ADMIN_ME);

		await act(() => result.current.logout());

		expect(requestsTo(fetchMock, LOGOUT)[0].body).toEqual({ refresh: "r-1" });
		expect(result.current.isAuthenticated).toBe(false);
		expect(queryClient.getQueryData(queryKeys.me)).toBeUndefined();
	});

	it("logout com access vencido envia o refresh rotacionado, não o antigo", async () => {
		setTokens({ access: "vencido", refresh: "r-antigo" });
		const fetchMock = mockFetch(({ route, headers, body }) => {
			if (route === "POST /api/v1/auth/token/refresh/") {
				return jsonResponse(200, { access: "a-novo", refresh: "r-novo" });
			}
			if (headers.get("Authorization") !== "Bearer a-novo") {
				return errorResponse(401, "UNAUTHENTICATED", "Token expirado.");
			}
			// Com rotação, o refresh antigo já está na blacklist do backend.
			return (body as { refresh: string }).refresh === "r-novo"
				? new Response(null, { status: 204 })
				: errorResponse(400, "VALIDATION", "Dados inválidos.");
		});
		const { result } = renderAuth();

		await act(() => result.current.logout());

		expect(
			requestsTo(fetchMock, LOGOUT).map((request) => request.body),
		).toEqual([{ refresh: "r-antigo" }, { refresh: "r-novo" }]);
		expect(fetchMock).toHaveLastResolvedWith(
			expect.objectContaining({ status: 204 }),
		);
		expect(hasSession()).toBe(false);
	});

	it("logout encerra a sessão local mesmo se o backend falhar", async () => {
		setTokens({ access: "a-1", refresh: "r-1" });
		mockFetch(() => errorResponse(500, "INTERNAL_ERROR", "Erro interno."));
		const { result } = renderAuth();

		await act(() => result.current.logout());

		expect(hasSession()).toBe(false);
	});

	it("logout sem refresh guardado não chama o backend", async () => {
		const fetchMock = mockFetch(() => new Response(null, { status: 204 }));
		const { result } = renderAuth();

		await act(() => result.current.logout());

		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("sessão encerrada fora do provider também descarta o cache", async () => {
		setTokens({ access: "a-1", refresh: "r-1" });
		const { result, queryClient } = renderAuth();
		queryClient.setQueryData(queryKeys.me, ADMIN_ME);

		act(() => setTokens({ access: "a-2", refresh: "r-2" }));
		expect(queryClient.getQueryData(queryKeys.me)).toEqual(ADMIN_ME);

		act(() => clearTokens());

		await waitFor(() => expect(result.current.isAuthenticated).toBe(false));
		expect(queryClient.getQueryData(queryKeys.me)).toBeUndefined();
	});
});
