import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { setTokens } from "#/auth/storage";
import {
	errorResponse,
	jsonResponse,
	mockFetch,
	REPORT_SUMMARY,
	REPORT_SUMMARY_ROUTE,
	requestsTo,
} from "#/test/http";
import { createQueryWrapper } from "#/test/query-wrapper";
import { queryKeys } from "./query-keys";
import { useReportSummary } from "./reports";

describe("useReportSummary", () => {
	it("busca o resumo com Bearer e guarda na chave centralizada", async () => {
		setTokens({ access: "a-1", refresh: "r-1" });
		const fetchMock = mockFetch(() => jsonResponse(200, REPORT_SUMMARY));
		const { queryClient, Wrapper } = createQueryWrapper();

		const { result } = renderHook(() => useReportSummary(), {
			wrapper: Wrapper,
		});

		await waitFor(() => expect(result.current.data).toEqual(REPORT_SUMMARY));
		expect(queryClient.getQueryData(queryKeys.reportSummary)).toEqual(
			REPORT_SUMMARY,
		);
		const requests = requestsTo(fetchMock, REPORT_SUMMARY_ROUTE);
		expect(requests).toHaveLength(1);
		expect(requests[0].headers.get("Authorization")).toBe("Bearer a-1");
	});

	it("expõe o erro tipado do backend", async () => {
		setTokens({ access: "a-1", refresh: "r-1" });
		mockFetch(() => errorResponse(403, "FORBIDDEN", "Você não tem permissão."));
		const { Wrapper } = createQueryWrapper();

		const { result } = renderHook(() => useReportSummary(), {
			wrapper: Wrapper,
		});

		await waitFor(() => expect(result.current.isError).toBe(true));
		expect(result.current.error).toMatchObject({
			code: "FORBIDDEN",
			message: "Você não tem permissão.",
		});
	});
});
