import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { setTokens } from "#/auth/storage";
import {
	errorResponse,
	jsonResponse,
	mockFetch,
	requestsTo,
} from "#/test/http";
import { createQueryWrapper } from "#/test/query-wrapper";
import {
	ACTIVE_TEACHER,
	CREATE_INSTITUTION_ROUTE,
	INSTITUTIONS_ROUTE,
	membershipsRoute,
	pageOf,
	SCHOOL_A,
	SCHOOL_B,
} from "#/test/teacher-fixtures";
import {
	useCreateInstitution,
	useCreateMembership,
	useInstitutions,
} from "./institutions";
import { queryKeys } from "./query-keys";

describe("useInstitutions", () => {
	it("busca todas de uma vez, no teto de page_size, e guarda na chave centralizada", async () => {
		setTokens({ access: "a-1", refresh: "r-1" });
		const page = pageOf([SCHOOL_A, SCHOOL_B]);
		const fetchMock = mockFetch(() => jsonResponse(200, page));
		const { queryClient, Wrapper } = createQueryWrapper();

		const { result } = renderHook(() => useInstitutions(), {
			wrapper: Wrapper,
		});

		await waitFor(() => expect(result.current.data).toEqual(page));
		expect(queryClient.getQueryData(queryKeys.institutions)).toEqual(page);
		const [request] = requestsTo(fetchMock, INSTITUTIONS_ROUTE);
		expect(request.url.searchParams.get("page_size")).toBe("100");
		expect(request.headers.get("Authorization")).toBe("Bearer a-1");
	});

	it("expõe o erro tipado do backend", async () => {
		setTokens({ access: "a-1", refresh: "r-1" });
		mockFetch(() => errorResponse(403, "FORBIDDEN", "Você não tem permissão."));
		const { Wrapper } = createQueryWrapper();

		const { result } = renderHook(() => useInstitutions(), {
			wrapper: Wrapper,
		});

		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(result.current.error).toMatchObject({ code: "FORBIDDEN" });
	});
});

describe("useCreateInstitution", () => {
	it("envia só o nome, devolve o id criado e invalida a lista", async () => {
		setTokens({ access: "a-1", refresh: "r-1" });
		const fetchMock = mockFetch(() => jsonResponse(201, SCHOOL_A));
		const { queryClient, Wrapper } = createQueryWrapper();
		const invalidate = vi.spyOn(queryClient, "invalidateQueries");

		const { result } = renderHook(() => useCreateInstitution(), {
			wrapper: Wrapper,
		});
		result.current.mutate({ name: "Escola Aurora" });

		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		expect(requestsTo(fetchMock, CREATE_INSTITUTION_ROUTE)[0].body).toEqual({
			name: "Escola Aurora",
		});
		expect(result.current.data).toEqual(SCHOOL_A);
		expect(invalidate).toHaveBeenCalledWith({
			queryKey: queryKeys.institutions,
		});
	});
});

describe("useCreateMembership", () => {
	it("vincula pelo e-mail na instituição certa e invalida os professores", async () => {
		setTokens({ access: "a-1", refresh: "r-1" });
		const fetchMock = mockFetch(() => jsonResponse(201, { id: "m-1" }));
		const { queryClient, Wrapper } = createQueryWrapper();
		const invalidate = vi.spyOn(queryClient, "invalidateQueries");

		const { result } = renderHook(() => useCreateMembership(), {
			wrapper: Wrapper,
		});
		result.current.mutate({
			institutionId: SCHOOL_A.id,
			teacher: ACTIVE_TEACHER,
		});

		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		const requests = requestsTo(fetchMock, membershipsRoute(SCHOOL_A.id));
		expect(requests).toHaveLength(1);
		// Só o que o endpoint aceita: o restante do professor não vai no corpo.
		expect(requests[0].body).toEqual({
			email: ACTIVE_TEACHER.email,
			name: ACTIVE_TEACHER.name,
		});
		expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.teachers });
	});

	it("expõe o erro do backend sem invalidar", async () => {
		setTokens({ access: "a-1", refresh: "r-1" });
		mockFetch(() => errorResponse(404, "NOT_FOUND", "Recurso não encontrado."));
		const { queryClient, Wrapper } = createQueryWrapper();
		const invalidate = vi.spyOn(queryClient, "invalidateQueries");

		const { result } = renderHook(() => useCreateMembership(), {
			wrapper: Wrapper,
		});
		result.current.mutate({
			institutionId: SCHOOL_A.id,
			teacher: ACTIVE_TEACHER,
		});

		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(result.current.error).toMatchObject({ code: "NOT_FOUND" });
		expect(invalidate).not.toHaveBeenCalled();
	});
});
