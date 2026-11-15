import type { Institution } from "#/api/institutions";
import type { Teacher } from "#/api/teachers";

export const TEACHERS_ROUTE = "GET /api/v1/teachers/";
export const CREATE_TEACHER_ROUTE = "POST /api/v1/teachers/";
export const INSTITUTIONS_ROUTE = "GET /api/v1/institutions/";
export const CREATE_INSTITUTION_ROUTE = "POST /api/v1/institutions/";

export function updateTeacherRoute(id: string) {
	return `PATCH /api/v1/teachers/${id}/`;
}

/** Caminho de uma instituição; o teste prefixa o método (`PATCH`, `DELETE`). */
export function institutionRoute(institutionId: string) {
	return `/api/v1/institutions/${institutionId}/`;
}

export function membershipsRoute(institutionId: string) {
	return `POST /api/v1/institutions/${institutionId}/memberships/`;
}

export const ACTIVE_TEACHER: Teacher = {
	id: "8a6e0f1c-0000-4000-8000-0000000000a1",
	email: "bia@escola.com",
	name: "Bia Barros",
	role: "TEACHER",
	is_active: true,
	// Meio-dia UTC: a data exibida é a mesma em qualquer fuso.
	created_at: "2026-03-05T12:00:00Z",
	memberships: [],
};

export const INACTIVE_TEACHER: Teacher = {
	id: "8a6e0f1c-0000-4000-8000-0000000000a2",
	email: "caio@escola.com",
	name: "Caio Costa",
	role: "TEACHER",
	is_active: false,
	created_at: "2026-01-20T12:00:00Z",
	memberships: [],
};

export const SCHOOL_A: Institution = {
	id: "8a6e0f1c-0000-4000-8000-0000000000b1",
	name: "Escola Aurora",
	is_active: true,
	created_at: "2026-01-10T12:00:00Z",
};

export const SCHOOL_B: Institution = {
	id: "8a6e0f1c-0000-4000-8000-0000000000b2",
	name: "Escola Boa Vista",
	is_active: true,
	created_at: "2026-01-11T12:00:00Z",
};

/** Envelope de paginação do DRF; `count` pode ser maior que a página devolvida. */
export function pageOf<T>(results: T[], count = results.length) {
	return { count, next: null, previous: null, results };
}
