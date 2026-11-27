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

export type Teacher = components["schemas"]["Teacher"];
export type TeacherCreateInput = components["schemas"]["TeacherCreate"];
export type TeacherUpdateInput = components["schemas"]["PatchedTeacherUpdate"];

type TeacherListParams = { page: number; pageSize: number };

/** `GET /teachers/` — uma página da listagem, paginada pelo backend. */
export function useTeachers({ page, pageSize }: TeacherListParams) {
	return useQuery({
		queryKey: queryKeys.teacherList({ page, pageSize }),
		queryFn: ({ signal }) =>
			apiClient.get("/api/v1/teachers/", {
				query: { page, page_size: pageSize },
				signal,
			}),
		// A página anterior segue visível enquanto a próxima carrega.
		placeholderData: keepPreviousData,
	});
}

// Criar, desativar e reativar mudam o total de professores ativos do Dashboard.
// Devolver a promise mantém a mutação pendente até a lista estar atualizada.
function invalidateTeacherData(queryClient: QueryClient) {
	return Promise.all([
		queryClient.invalidateQueries({ queryKey: queryKeys.teachers }),
		queryClient.invalidateQueries({ queryKey: queryKeys.reportSummary }),
	]);
}

/** `POST /teachers/` — cadastra um professor por nome e e-mail. */
export function useCreateTeacher() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: (input: TeacherCreateInput) =>
			apiClient.post("/api/v1/teachers/", { body: input }),
		onSuccess: () => invalidateTeacherData(queryClient),
	});
}

type TeacherUpdateVariables = { id: string; changes: TeacherUpdateInput };

/** `PATCH /teachers/{id}/` — edita o nome, desativa ou reativa (`is_active`). */
export function useUpdateTeacher() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: ({ id, changes }: TeacherUpdateVariables) =>
			apiClient.patch("/api/v1/teachers/{id}/", {
				params: { id },
				body: changes,
			}),
		onSuccess: () => invalidateTeacherData(queryClient),
	});
}
