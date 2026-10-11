import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "./client";
import { queryKeys } from "./query-keys";
import type { components } from "./types.gen";

export type Institution = components["schemas"]["Institution"];
export type InstitutionCreateInput = components["schemas"]["InstitutionCreate"];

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

/** `POST /institutions/` — cadastra uma instituição só com o nome. */
export function useCreateInstitution() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: InstitutionCreateInput) =>
			apiClient.post("/api/v1/institutions/", { body: input }),
		// Devolver a promise mantém a mutação pendente até o select ter a nova opção.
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
