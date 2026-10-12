import {
	keepPreviousData,
	type QueryClient,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { apiClient } from "./client";
import { queryKeys } from "./query-keys";
import type { components } from "./types.gen";

export type WellbeingCategory = components["schemas"]["WellbeingCategory"];
export type WellbeingModule = components["schemas"]["WellbeingModule"];
export type WellbeingMedia = components["schemas"]["WellbeingMedia"];
export type WellbeingMediaKind = components["schemas"]["KindEnum"];
export type WellbeingModuleCreateInput =
	components["schemas"]["WellbeingModuleCreate"];
export type WellbeingModuleUpdateInput =
	components["schemas"]["PatchedWellbeingModuleUpdate"];

// O select de categoria mostra todas de uma vez; 100 é o teto de `page_size` do backend.
const CATEGORY_LIST_PAGE_SIZE = 100;

/** `GET /wellbeing/categories/` — categorias para a coluna e o select do módulo. */
export function useWellbeingCategories() {
	return useQuery({
		queryKey: queryKeys.wellbeingCategories,
		queryFn: ({ signal }) =>
			apiClient.get("/api/v1/wellbeing/categories/", {
				query: { page_size: CATEGORY_LIST_PAGE_SIZE },
				signal,
			}),
	});
}

type ModuleListParams = { page: number; pageSize: number };

/** `GET /wellbeing/modules/` — uma página da listagem, paginada pelo backend. */
export function useWellbeingModules({ page, pageSize }: ModuleListParams) {
	return useQuery({
		queryKey: queryKeys.wellbeingModuleList({ page, pageSize }),
		queryFn: ({ signal }) =>
			apiClient.get("/api/v1/wellbeing/modules/", {
				query: { page, page_size: pageSize },
				signal,
			}),
		// A página anterior segue visível enquanto a próxima carrega.
		placeholderData: keepPreviousData,
	});
}

/** `GET /wellbeing/modules/{id}/` — o módulo aberto no diálogo, com as mídias. */
export function useWellbeingModule(id: string) {
	return useQuery({
		queryKey: queryKeys.wellbeingModuleDetail(id),
		queryFn: ({ signal }) =>
			apiClient.get("/api/v1/wellbeing/modules/{id}/", {
				params: { id },
				signal,
			}),
	});
}

// A base cobre a listagem e o detalhe: a mídia vem dentro do módulo.
// Devolver a promise mantém a mutação pendente até o dado estar atualizado.
function invalidateModuleData(queryClient: QueryClient) {
	return queryClient.invalidateQueries({
		queryKey: queryKeys.wellbeingModules,
	});
}

/** `POST /wellbeing/modules/` — cadastra um módulo; a resposta traz o `id` criado. */
export function useCreateWellbeingModule() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: WellbeingModuleCreateInput) =>
			apiClient.post("/api/v1/wellbeing/modules/", { body: input }),
		onSuccess: () => invalidateModuleData(queryClient),
	});
}

type ModuleUpdateVariables = {
	id: string;
	changes: WellbeingModuleUpdateInput;
};

/** `PATCH /wellbeing/modules/{id}/` — edita os dados do módulo. */
export function useUpdateWellbeingModule() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ id, changes }: ModuleUpdateVariables) =>
			apiClient.patch("/api/v1/wellbeing/modules/{id}/", {
				params: { id },
				body: changes,
			}),
		onSuccess: () => invalidateModuleData(queryClient),
	});
}

/** `DELETE /wellbeing/modules/{id}/` — exclui o módulo e as mídias dele. */
export function useDeleteWellbeingModule() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (id: string) =>
			apiClient.delete("/api/v1/wellbeing/modules/{id}/", { params: { id } }),
		onSuccess: () => invalidateModuleData(queryClient),
	});
}

type MediaUploadVariables = {
	moduleId: string;
	kind: WellbeingMediaKind;
	file: File;
	caption?: string;
};

/** `POST /wellbeing/modules/{id}/media/` — envia um arquivo em `multipart/form-data`. */
export function useUploadWellbeingMedia() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ moduleId, kind, file, caption }: MediaUploadVariables) => {
			const formData = new FormData();
			formData.append("kind", kind);
			formData.append("file", file);
			if (caption) {
				formData.append("caption", caption);
			}
			return apiClient.post("/api/v1/wellbeing/modules/{id}/media/", {
				params: { id: moduleId },
				body: formData,
			});
		},
		onSuccess: () => invalidateModuleData(queryClient),
	});
}

type MediaDeleteVariables = { moduleId: string; mediaId: string };

/** `DELETE /wellbeing/modules/{id}/media/{media_id}/` — remove uma mídia do módulo. */
export function useDeleteWellbeingMedia() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ moduleId, mediaId }: MediaDeleteVariables) =>
			apiClient.delete("/api/v1/wellbeing/modules/{id}/media/{media_id}/", {
				params: { id: moduleId, media_id: mediaId },
			}),
		onSuccess: () => invalidateModuleData(queryClient),
	});
}
