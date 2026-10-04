import { QueryClient } from "@tanstack/react-query";
import { ApiError } from "./errors";

const MAX_RETRIES = 2;

// Erro 4xx é resposta definitiva do backend (validação, permissão, 404):
// repetir só atrasa a mensagem. Retentativa fica para rede e 5xx.
function shouldRetry(failureCount: number, error: unknown): boolean {
	if (error instanceof ApiError && error.status < 500) {
		return false;
	}
	return failureCount < MAX_RETRIES;
}

export function createQueryClient(): QueryClient {
	return new QueryClient({
		defaultOptions: {
			queries: { retry: shouldRetry },
			mutations: { retry: false },
		},
	});
}
