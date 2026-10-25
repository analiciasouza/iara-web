import {
	keepPreviousData,
	useMutation,
	useQuery,
	useQueryClient,
} from "@tanstack/react-query";
import { apiClient } from "./client";
import { queryKeys } from "./query-keys";
import type { components } from "./types.gen";

export type Institution = components["schemas"]["Institution"];
export type InstitutionCreateInput = components["schemas"]["InstitutionCreate"];
export type InstitutionUpdateInput =
	components["schemas"]["PatchedInstitutionUpdate"];

// O select de vínculo mostra todas de uma vez; 100 é o teto de `page_size` do backend.
const INSTITUTION_LIST_PAGE_SIZE = 100;

/** `GET /institutions/` — instituições para o select de vínculo. */
export function useInstitutions() {
	return useQuery({
		queryKey: queryKeys.institutions,
		queryFn: ({ signal }) =>
			apiClient.get("/api/v1/institutions/", {
				query: { page_size: INSTITUTION_LIST_PAGE_SIZE },
				signal,
			}),
	});
}

type InstitutionListParams = { page: number; pageSize: number };

/** `GET /institutions/` — uma página da tela de Instituições, paginada pelo backend. */
export function useInstitutionList({ page, pageSize }: InstitutionListParams) {
	return useQuery({
		queryKey: queryKeys.institutionList({ page, pageSize }),
		queryFn: ({ signal }) =>
			apiClient.get("/api/v1/institutions/", {
				query: { page, page_size: pageSize },
				signal,
			}),
		// A página anterior segue visível enquanto a próxima carrega.
		placeholderData: keepPreviousData,
	});
}

/** `POST /institutions/` — cadastra uma instituição só com o nome. */
export function useCreateInstitution() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: InstitutionCreateInput) =>
			apiClient.post("/api/v1/institutions/", { body: input }),
		// A base invalida o select de vínculo e a tela de Instituições. Devolver a
		// promise mantém a mutação pendente até a lista ter a nova instituição.
		onSuccess: () =>
			queryClient.invalidateQueries({ queryKey: queryKeys.institutions }),
	});
}

type InstitutionUpdateVariables = {
	id: string;
	changes: InstitutionUpdateInput;
};

/** `PATCH /institutions/{id}/` — nome e status (desativar e reativar). */
export function useUpdateInstitution() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ id, changes }: InstitutionUpdateVariables) =>
			apiClient.patch("/api/v1/institutions/{id}/", {
				params: { id },
				body: changes,
			}),
		onSuccess: () =>
			queryClient.invalidateQueries({ queryKey: queryKeys.institutions }),
	});
}

/** `DELETE /institutions/{id}/` — o backend recusa se houver professor vinculado. */
export function useDeleteInstitution() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (id: string) =>
			apiClient.delete("/api/v1/institutions/{id}/", { params: { id } }),
		onSuccess: () =>
			queryClient.invalidateQueries({ queryKey: queryKeys.institutions }),
	});
}

type MembershipVariables = {
	institutionId: string;
	/** O backend localiza o professor pelo e-mail; o nome só vale se a conta ainda não existir. */
	teacher: { email: string; name: string };
};

/** `POST /institutions/{id}/memberships/` — vincula o professor à instituição pelo e-mail. */
export function useCreateMembership() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ institutionId, teacher }: MembershipVariables) =>
			apiClient.post("/api/v1/institutions/{id}/memberships/", {
				params: { id: institutionId },
				body: { email: teacher.email, name: teacher.name },
			}),
		// O endpoint cria a conta do professor quando o e-mail ainda não existe.
		onSuccess: () =>
			queryClient.invalidateQueries({ queryKey: queryKeys.teachers }),
	});
}
