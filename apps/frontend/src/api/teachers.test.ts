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
	CREATE_TEACHER_ROUTE,
	INACTIVE_TEACHER,
	pageOf,
	TEACHERS_ROUTE,
	updateTeacherRoute,
} from "#/test/teacher-fixtures";
import { queryKeys } from "./query-keys";
import { useCreateTeacher, useTeachers, useUpdateTeacher } from "./teachers";

describe("useTeachers", () => {
	it("busca a página pedida com Bearer e guarda na chave derivada da base", async () => {
		setTokens({ access: "a-1", refresh: "r-1" });
		const page = pageOf([ACTIVE_TEACHER, INACTIVE_TEACHER], 45);
		const fetchMock = mockFetch(() => jsonResponse(200, page));
		const { queryClient, Wrapper } = createQueryWrapper();

		const { result } = renderHook(
			() => useTeachers({ page: 2, pageSize: 20 }),
			{ wrapper: Wrapper },
		);

		await waitFor(() => expect(result.current.data).toEqual(page));
		const [request] = requestsTo(fetchMock, TEACHERS_ROUTE);
		expect(request.url.searchParams.get("page")).toBe("2");
		expect(request.url.searchParams.get("page_size")).toBe("20");
		expect(request.headers.get("Authorization")).toBe("Bearer a-1");

		const listKey = queryKeys.teacherList({ page: 2, pageSize: 20 });
		expect(queryClient.getQueryData(listKey)).toEqual(page);
		// Invalidar a base precisa alcançar todas as páginas.
		expect(listKey.slice(0, queryKeys.teachers.length)).toEqual([
			...queryKeys.teachers,
		]);
	});

	it("mantém a página anterior visível enquanto a próxima carrega", async () => {
		setTokens({ access: "a-1", refresh: "r-1" });
		const firstPage = pageOf([ACTIVE_TEACHER], 21);
		const secondPage = pageOf([INACTIVE_TEACHER], 21);
		mockFetch(({ url }) =>
			jsonResponse(
				200,
				url.searchParams.get("page") === "1" ? firstPage : secondPage,
			),
		);
		const { Wrapper } = createQueryWrapper();

		const { result, rerender } = renderHook(
			({ page }) => useTeachers({ page, pageSize: 20 }),
			{ wrapper: Wrapper, initialProps: { page: 1 } },
		);
		await waitFor(() => expect(result.current.data).toEqual(firstPage));

		rerender({ page: 2 });

		expect(result.current.isPlaceholderData).toBe(true);
		expect(result.current.data).toEqual(firstPage);
		await waitFor(() => expect(result.current.data).toEqual(secondPage));
	});

	it("expõe o erro tipado do backend", async () => {
		setTokens({ access: "a-1", refresh: "r-1" });
		mockFetch(() => errorResponse(403, "FORBIDDEN", "Você não tem permissão."));
		const { Wrapper } = createQueryWrapper();

		const { result } = renderHook(
			() => useTeachers({ page: 1, pageSize: 20 }),
			{ wrapper: Wrapper },
		);

		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(result.current.error).toMatchObject({
			code: "FORBIDDEN",
			message: "Você não tem permissão.",
		});
	});
});

describe("useCreateTeacher", () => {
	it("envia nome e e-mail e invalida a lista e o resumo do Dashboard", async () => {
		setTokens({ access: "a-1", refresh: "r-1" });
		const fetchMock = mockFetch(() => jsonResponse(201, ACTIVE_TEACHER));
		const { queryClient, Wrapper } = createQueryWrapper();
		const invalidate = vi.spyOn(queryClient, "invalidateQueries");

		const { result } = renderHook(() => useCreateTeacher(), {
			wrapper: Wrapper,
		});
		result.current.mutate({ name: "Bia Barros", email: "bia@escola.com" });

		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		expect(requestsTo(fetchMock, CREATE_TEACHER_ROUTE)[0].body).toEqual({
			name: "Bia Barros",
			email: "bia@escola.com",
		});
		expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.teachers });
		expect(invalidate).toHaveBeenCalledWith({
			queryKey: queryKeys.reportSummary,
		});
	});

	it("não invalida nada quando o backend recusa", async () => {
		setTokens({ access: "a-1", refresh: "r-1" });
		mockFetch(() =>
			errorResponse(400, "VALIDATION", "Dados inválidos.", {
				email: ["Insira um endereço de e-mail válido."],
			}),
		);
		const { queryClient, Wrapper } = createQueryWrapper();
		const invalidate = vi.spyOn(queryClient, "invalidateQueries");

		const { result } = renderHook(() => useCreateTeacher(), {
			wrapper: Wrapper,
		});
		result.current.mutate({ name: "Bia", email: "x" });

		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(result.current.error).toMatchObject({
			code: "VALIDATION",
			details: { email: ["Insira um endereço de e-mail válido."] },
		});
		expect(invalidate).not.toHaveBeenCalled();
	});
});

describe("useUpdateTeacher", () => {
	it("faz PATCH no professor certo e invalida a lista e o resumo", async () => {
		setTokens({ access: "a-1", refresh: "r-1" });
		const fetchMock = mockFetch(() =>
			jsonResponse(200, { ...ACTIVE_TEACHER, is_active: false }),
		);
		const { queryClient, Wrapper } = createQueryWrapper();
		const invalidate = vi.spyOn(queryClient, "invalidateQueries");

		const { result } = renderHook(() => useUpdateTeacher(), {
			wrapper: Wrapper,
		});
		result.current.mutate({
			id: ACTIVE_TEACHER.id,
			changes: { is_active: false },
		});

		await waitFor(() => expect(result.current.isSuccess).toBe(true));
		const requests = requestsTo(
			fetchMock,
			updateTeacherRoute(ACTIVE_TEACHER.id),
		);
		expect(requests).toHaveLength(1);
		expect(requests[0].body).toEqual({ is_active: false });
		expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.teachers });
		expect(invalidate).toHaveBeenCalledWith({
			queryKey: queryKeys.reportSummary,
		});
	});
});
