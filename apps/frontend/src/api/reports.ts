import { useQuery } from "@tanstack/react-query";
import { apiClient } from "./client";
import { queryKeys } from "./query-keys";
import type { components } from "./types.gen";

export type ReportSummary = components["schemas"]["Summary"];

/** `GET /reports/summary/` — os três números do Dashboard. */
export function useReportSummary() {
	return useQuery({
		queryKey: queryKeys.reportSummary,
		queryFn: ({ signal }) =>
			apiClient.get("/api/v1/reports/summary/", { signal }),
	});
}
