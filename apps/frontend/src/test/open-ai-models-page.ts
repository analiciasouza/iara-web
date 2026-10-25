import { screen, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { openAdminPage, type RouteHandlers } from "./open-admin-page";

/** Abre a tela "Modelo de IA" com sessão de admin e as rotas declaradas. */
export function openAIModelsPage(handlers: RouteHandlers) {
	return openAdminPage(handlers, "/ai-models");
}

/** Área de conteúdo da tela, sem o menu lateral. */
export function aiModelsMain() {
	return screen.findByRole("main");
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
