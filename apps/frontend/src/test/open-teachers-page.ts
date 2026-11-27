import { screen } from "@testing-library/react";
import { openAdminPage, type RouteHandlers } from "./open-admin-page";

/** Abre `/teachers` com sessão de admin e só as rotas que o teste declarar. */
export function openTeachersPage(handlers: RouteHandlers, path = "/teachers") {
	return openAdminPage(handlers, path);
}

/** Linha da tabela de um professor, pelo nome. */
export function teacherRow(name: string) {
	return screen.findByRole("row", { name: new RegExp(name) });
}
