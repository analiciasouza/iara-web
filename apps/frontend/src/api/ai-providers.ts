import {
	keepPreviousData,
	type QueryClient,
	skipToken,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { apiClient } from "./client";
import { queryKeys } from "./query-keys";
import type { components } from "./types.gen";

export type AIProvider = components["schemas"]["AIProvider"];
export type AIProviderCreateInput = components["schemas"]["AIProviderCreate"];
export type AIProviderUpdateInput =
	components["schemas"]["PatchedAIProviderUpdate"];
export type ProviderType = components["schemas"]["ProviderTypeEnum"];
export type ConnectionCheck = components["schemas"]["ConnectionCheck"];

type AIProviderListParams = { page: number; pageSize: number };

/** `GET /ai/providers/` — uma página dos modelos de IA; o ativo vem primeiro. */
export function useAIProviders({ page, pageSize }: AIProviderListParams) {
	return useQuery({
		queryKey: queryKeys.aiProviderList({ page, pageSize }),
		queryFn: ({ signal }) =>
			apiClient.get("/api/v1/ai/providers/", {
				query: { page, page_size: pageSize },
				signal,
			}),
		placeholderData: keepPreviousData,
	});
}

/**
 * `GET /ai/providers/{id}/models/` — modelos que o provedor salvo expõe. Só
 * existe para provedor já cadastrado; sem `id`, a busca não sai.
 */
export function useAIProviderModels(id: string | undefined) {
	return useQuery({
		queryKey: queryKeys.aiProviderModels(id),
		queryFn: id
			? ({ signal }) =>
					apiClient.get("/api/v1/ai/providers/{id}/models/", {
						params: { id },
						signal,
					})
			: skipToken,
		// Cada tentativa espera o provedor por até 10 s: repetir só prolonga o
		// carregando, e o campo livre de reserva já cobre a falha.
		retry: false,
	});
}

// Invalida a base: lista e modelos de cada provedor (a URL ou a chave podem ter mudado).
// Devolver a promise mantém a mutação pendente até a lista estar atualizada.
function invalidateProviderData(queryClient: QueryClient) {
	return queryClient.invalidateQueries({ queryKey: queryKeys.aiProviders });
}

/** `POST /ai/providers/` — cadastra um provedor, que nasce inativo. */
export function useCreateAIProvider() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: AIProviderCreateInput) =>
			apiClient.post("/api/v1/ai/providers/", { body: input }),
		onSuccess: () => invalidateProviderData(queryClient),
	});
}

type AIProviderUpdateVariables = { id: string; changes: AIProviderUpdateInput };

/** `PATCH /ai/providers/{id}/` — sem `api_key`, a chave salva é mantida. */
export function useUpdateAIProvider() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ id, changes }: AIProviderUpdateVariables) =>
			apiClient.patch("/api/v1/ai/providers/{id}/", {
				params: { id },
				body: changes,
			}),
		onSuccess: () => invalidateProviderData(queryClient),
	});
}

/** `DELETE /ai/providers/{id}/` — o backend recusa apagar o ativo. */
export function useDeleteAIProvider() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (id: string) =>
			apiClient.delete("/api/v1/ai/providers/{id}/", { params: { id } }),
		onSuccess: () => invalidateProviderData(queryClient),
	});
}

/** `POST /ai/providers/{id}/activate/` — torna este o ativo e desativa o anterior. */
export function useActivateAIProvider() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (id: string) =>
			apiClient.post("/api/v1/ai/providers/{id}/activate/", { params: { id } }),
		onSuccess: () => invalidateProviderData(queryClient),
	});
}

/** `POST /ai/providers/{id}/test/` — testa os dados salvos; não muda nada no servidor. */
export function useTestAIProvider() {
	return useMutation({
		mutationFn: (id: string) =>
			apiClient.post("/api/v1/ai/providers/{id}/test/", { params: { id } }),
	});
}
