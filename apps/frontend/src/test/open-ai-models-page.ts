import { screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { jsonResponse, REPORT_SUMMARY, REPORT_SUMMARY_ROUTE } from "./http";
import { openAdminPage, type RouteHandlers } from "./open-admin-page";

/** Abre o Dashboard com sessão de admin, os três números e as rotas declaradas. */
export function openDashboard(handlers: RouteHandlers) {
	return openAdminPage(
		{
			[REPORT_SUMMARY_ROUTE]: () => jsonResponse(200, REPORT_SUMMARY),
			...handlers,
		},
		"/",
	);
}

export function aiProvidersBlock() {
	return screen.findByRole("region", { name: "Modelo de IA" });
}

/** Linha da tabela de modelos, pelo nome do provedor. */
export function providerRow(name: string) {
	return screen.findByRole("row", { name: new RegExp(name) });
}

/** Escolhe a opção de um select do Radix pelo rótulo do gatilho. */
export async function chooseOption(
	user: UserEvent,
	container: HTMLElement,
	label: string,
	option: string,
) {
	await user.click(
		await within(container).findByRole("combobox", { name: label }),
	);
	await user.click(await screen.findByRole("option", { name: option }));
}
