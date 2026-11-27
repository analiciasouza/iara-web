import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { setTokens } from "#/auth/storage";
import {
	ADMIN_ME,
	errorResponse,
	jsonResponse,
	mockFetch,
	requestsTo,
} from "#/test/http";
import { createQueryWrapper } from "#/test/query-wrapper";
import { obtainTokenPair, revokeRefreshToken, useMe } from "./auth";
import { queryKeys } from "./query-keys";

describe("api de autenticação", () => {
	it("obtainTokenPair envia as credenciais sem Bearer e devolve só o par", async () => {
		setTokens({ access: "antigo", refresh: "antigo" });
		const fetchMock = mockFetch(() =>
			jsonResponse(200, {
				email: "admin@escola.com",
				access: "a-1",
				refresh: "r-1",
			}),
		);

		await expect(
			obtainTokenPair({ email: "admin@escola.com", password: "segredo" }),
		).resolves.toEqual({ access: "a-1", refresh: "r-1" });

		const [request] = requestsTo(fetchMock, "POST /api/v1/auth/token/");
		expect(request.body).toEqual({
			email: "admin@escola.com",
			password: "segredo",
		});
		expect(request.headers.has("Authorization")).toBe(false);
	});

	it("revokeRefreshToken envia o refresh atual para o logout com Bearer", async () => {
		setTokens({ access: "a-1", refresh: "r-1" });
		const fetchMock = mockFetch(() => new Response(null, { status: 204 }));

		await revokeRefreshToken();

		const [request] = requestsTo(fetchMock, "POST /api/v1/auth/logout/");
		expect(request.body).toEqual({ refresh: "r-1" });
		expect(request.headers.get("Authorization")).toBe("Bearer a-1");
	});

	it("revokeRefreshToken sem refresh no momento do envio deixa o backend recusar", async () => {
		const fetchMock = mockFetch(() =>
			errorResponse(400, "VALIDATION", "Dados inválidos.", {
				refresh: ["Este campo não pode ser em branco."],
			}),
		);

		await expect(revokeRefreshToken()).rejects.toMatchObject({
			code: "VALIDATION",
		});
		expect(requestsTo(fetchMock, "POST /api/v1/auth/logout/")[0].body).toEqual({
			refresh: "",
		});
	});

	it("useMe busca o perfil e guarda na chave centralizada", async () => {
		setTokens({ access: "a-1", refresh: "r-1" });
		mockFetch(() => jsonResponse(200, ADMIN_ME));
		const { queryClient, Wrapper } = createQueryWrapper();

		const { result } = renderHook(() => useMe(), { wrapper: Wrapper });

		await waitFor(() => expect(result.current.data).toEqual(ADMIN_ME));
		expect(queryClient.getQueryData(queryKeys.me)).toEqual(ADMIN_ME);
	});
});
