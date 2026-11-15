import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Institution } from "#/api/institutions";
import {
	deferredResponse,
	errorResponse,
	jsonResponse,
	requestsTo,
} from "#/test/http";
import { openTeachersPage, teacherRow } from "#/test/open-teachers-page";
import {
	ACTIVE_TEACHER,
	CREATE_INSTITUTION_ROUTE,
	INSTITUTIONS_ROUTE,
	membershipsRoute,
	pageOf,
	SCHOOL_A,
	SCHOOL_B,
	TEACHERS_ROUTE,
} from "#/test/teacher-fixtures";

vi.mock("@tanstack/react-devtools", () => ({ TanStackDevtools: () => null }));

const NEW_SCHOOL: Institution = {
	id: "8a6e0f1c-0000-4000-8000-0000000000b9",
	name: "Escola Nova",
	is_active: true,
	created_at: "2026-10-11T12:00:00Z",
};

const LINK_TO_A = membershipsRoute(SCHOOL_A.id);
const LINK_TO_NEW = membershipsRoute(NEW_SCHOOL.id);

const teachersList = {
	[TEACHERS_ROUTE]: () => jsonResponse(200, pageOf([ACTIVE_TEACHER])),
};

function institutionsList(institutions: Institution[]) {
	return {
		[INSTITUTIONS_ROUTE]: () => jsonResponse(200, pageOf(institutions)),
	};
}

/** Backend em memória: a instituição criada passa a aparecer na listagem. */
function institutionsBackend(initial: Institution[]) {
	const institutions = [...initial];
	return {
		[INSTITUTIONS_ROUTE]: () => jsonResponse(200, pageOf(institutions)),
		[CREATE_INSTITUTION_ROUTE]: () => {
			institutions.push(NEW_SCHOOL);
			return jsonResponse(201, NEW_SCHOOL);
		},
	};
}

async function openLinkDialog() {
	const user = userEvent.setup();
	const row = await teacherRow("Bia Barros");
	await user.click(
		within(row).getByRole("button", {
			name: "Vincular Bia Barros a uma instituição",
		}),
	);
	const dialog = await screen.findByRole("dialog", {
		name: "Vincular a instituição",
	});
	return { user, dialog };
}

function institutionSelect(dialog: HTMLElement) {
	return within(dialog).findByRole("combobox", { name: "Instituição" });
}

async function chooseInstitution(
	user: ReturnType<typeof userEvent.setup>,
	dialog: HTMLElement,
	name: string,
) {
	await user.click(await institutionSelect(dialog));
	await user.click(await screen.findByRole("option", { name }));
}

async function createInstitution(
	user: ReturnType<typeof userEvent.setup>,
	dialog: HTMLElement,
	name: string,
) {
	await user.type(
		await within(dialog).findByLabelText("Nome da nova instituição"),
		name,
	);
	await user.click(
		within(dialog).getByRole("button", { name: "Cadastrar instituição" }),
	);
}

describe("rota /teachers — vincular a instituição", () => {
	it("não oferece instituição desativada no select", async () => {
		openTeachersPage({
			...teachersList,
			...institutionsList([SCHOOL_A, { ...SCHOOL_B, is_active: false }]),
		});
		const { user, dialog } = await openLinkDialog();

		await user.click(await institutionSelect(dialog));

		const options = await screen.findAllByRole("option");
		expect(options.map((option) => option.textContent)).toEqual([
			"Escola Aurora",
		]);
	});

	it("diz de quem é o vínculo e lista as instituições no select", async () => {
		openTeachersPage({
			...teachersList,
			...institutionsList([SCHOOL_A, SCHOOL_B]),
		});
		const { user, dialog } = await openLinkDialog();

		expect(dialog).toHaveAccessibleDescription(
			"Escolha a instituição de Bia Barros (bia@escola.com).",
		);
		const select = await institutionSelect(dialog);
		expect(select).toHaveTextContent("Selecione uma instituição");

		await user.click(select);

		const options = await screen.findAllByRole("option");
		expect(options.map((option) => option.textContent)).toEqual([
			"Escola Aurora",
			"Escola Boa Vista",
		]);
	});

	it("lista embaixo as instituições a que o professor já está vinculado", async () => {
		openTeachersPage({
			[TEACHERS_ROUTE]: () =>
				jsonResponse(
					200,
					pageOf([
						{
							...ACTIVE_TEACHER,
							memberships: [
								{ id: "m-1", institution: SCHOOL_A, is_active: true },
								{
									id: "m-2",
									institution: { ...SCHOOL_B, is_active: false },
									is_active: true,
								},
							],
						},
					]),
				),
			...institutionsList([SCHOOL_A, SCHOOL_B]),
		});
		const { dialog } = await openLinkDialog();

		const linked = await within(dialog).findByRole("region", {
			name: "Instituições vinculadas",
		});
		expect(
			within(linked)
				.getAllByRole("listitem")
				.map((item) => item.textContent),
		).toEqual(["Escola Aurora", "Escola Boa Vista (desativada)"]);
	});

	it("avisa quando o professor ainda não tem vínculo", async () => {
		openTeachersPage({
			...teachersList,
			...institutionsList([SCHOOL_A]),
		});
		const { dialog } = await openLinkDialog();

		const linked = await within(dialog).findByRole("region", {
			name: "Instituições vinculadas",
		});
		expect(linked).toHaveTextContent("Nenhuma instituição vinculada ainda.");
	});

	it("vincula pelo e-mail do professor, travando o envio até a resposta", async () => {
		const pendingLink = deferredResponse();
		const { fetchMock } = openTeachersPage({
			...teachersList,
			...institutionsList([SCHOOL_A, SCHOOL_B]),
			[LINK_TO_A]: () => pendingLink.promise,
		});
		const { user, dialog } = await openLinkDialog();

		await chooseInstitution(user, dialog, "Escola Aurora");
		await user.click(within(dialog).getByRole("button", { name: "Vincular" }));

		expect(
			await within(dialog).findByRole("button", { name: "Vinculando…" }),
		).toBeDisabled();
		expect(
			within(dialog).getByRole("button", {
				name: "Cadastrar nova instituição",
			}),
		).toBeDisabled();
		// Esc não fecha no meio do envio.
		await user.keyboard("{Escape}");
		expect(dialog).toBeInTheDocument();

		pendingLink.resolve(jsonResponse(201, { id: "m-1" }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, LINK_TO_A)[0].body).toEqual({
			email: "bia@escola.com",
			name: "Bia Barros",
		});
		expect(
			await screen.findByText(
				"Vínculo de Bia Barros com Escola Aurora registrado.",
			),
		).toBeInTheDocument();
	});

	it("exige escolher uma instituição antes de chamar o backend", async () => {
		const { fetchMock } = openTeachersPage({
			...teachersList,
			...institutionsList([SCHOOL_A]),
		});
		const { user, dialog } = await openLinkDialog();
		const select = await institutionSelect(dialog);

		await user.click(within(dialog).getByRole("button", { name: "Vincular" }));

		const message = await within(dialog).findByText(
			"Selecione uma instituição.",
		);
		expect(select).toHaveAttribute("aria-invalid", "true");
		expect(select).toHaveAttribute("aria-describedby", message.id);
		expect(requestsTo(fetchMock, LINK_TO_A)).toHaveLength(0);
	});

	it("erro do backend em campo que não é do formulário vira alerta", async () => {
		openTeachersPage({
			...teachersList,
			...institutionsList([SCHOOL_A]),
			[LINK_TO_A]: () =>
				errorResponse(400, "VALIDATION", "Dados inválidos.", {
					email: ["Insira um endereço de e-mail válido."],
				}),
		});
		const { user, dialog } = await openLinkDialog();

		await chooseInstitution(user, dialog, "Escola Aurora");
		await user.click(within(dialog).getByRole("button", { name: "Vincular" }));

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(
			"Insira um endereço de e-mail válido.",
		);
		expect(
			within(dialog).getByRole("button", { name: "Vincular" }),
		).toBeEnabled();
	});

	it("instituição que deixou de existir vira alerta de não encontrado", async () => {
		openTeachersPage({
			...teachersList,
			...institutionsList([SCHOOL_A]),
			[LINK_TO_A]: () =>
				errorResponse(404, "NOT_FOUND", "Recurso não encontrado."),
		});
		const { user, dialog } = await openLinkDialog();

		await chooseInstitution(user, dialog, "Escola Aurora");
		await user.click(within(dialog).getByRole("button", { name: "Vincular" }));

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(
			"Recurso não encontrado.",
		);
	});

	it("enquanto as instituições carregam, mostra skeleton no lugar do select", async () => {
		const pendingInstitutions = deferredResponse();
		openTeachersPage({
			...teachersList,
			[INSTITUTIONS_ROUTE]: () => pendingInstitutions.promise,
		});
		const { dialog } = await openLinkDialog();

		expect(
			within(dialog).getByText("Carregando instituições…"),
		).toBeInTheDocument();
		expect(dialog.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(2);
		expect(within(dialog).queryByRole("combobox")).not.toBeInTheDocument();

		pendingInstitutions.resolve(jsonResponse(200, pageOf([SCHOOL_A])));

		await institutionSelect(dialog);
		expect(dialog.querySelector('[data-slot="skeleton"]')).toBeNull();
	});

	it("em erro ao carregar as instituições, permite tentar novamente", async () => {
		let attempts = 0;
		openTeachersPage({
			...teachersList,
			[INSTITUTIONS_ROUTE]: () => {
				attempts += 1;
				return attempts === 1
					? errorResponse(403, "FORBIDDEN", "Você não tem permissão.")
					: jsonResponse(200, pageOf([SCHOOL_A]));
			},
		});
		const { user, dialog } = await openLinkDialog();

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(
			"Você não tem permissão.",
		);
		expect(within(dialog).queryByRole("combobox")).not.toBeInTheDocument();

		await user.click(
			within(dialog).getByRole("button", { name: "Tentar novamente" }),
		);

		await institutionSelect(dialog);
		expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
	});

	it("Esc fecha sem vincular quando não há envio em andamento", async () => {
		const { fetchMock } = openTeachersPage({
			...teachersList,
			...institutionsList([SCHOOL_A]),
		});
		const { user, dialog } = await openLinkDialog();
		await institutionSelect(dialog);

		await user.keyboard("{Escape}");

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, LINK_TO_A)).toHaveLength(0);
	});

	it("cancelar fecha sem vincular", async () => {
		const { fetchMock } = openTeachersPage({
			...teachersList,
			...institutionsList([SCHOOL_A]),
		});
		const { user, dialog } = await openLinkDialog();
		await institutionSelect(dialog);

		await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, LINK_TO_A)).toHaveLength(0);
	});
});

describe("rota /teachers — cadastrar instituição dentro do vínculo", () => {
	it("cadastra a nova instituição, deixa-a escolhida e vincula a ela", async () => {
		const { fetchMock } = openTeachersPage({
			...teachersList,
			...institutionsBackend([SCHOOL_A]),
			[LINK_TO_NEW]: () => jsonResponse(201, { id: "m-1" }),
		});
		const { user, dialog } = await openLinkDialog();

		await user.click(
			await within(dialog).findByRole("button", {
				name: "Cadastrar nova instituição",
			}),
		);
		expect(within(dialog).queryByRole("combobox")).not.toBeInTheDocument();
		await createInstitution(user, dialog, "Escola Nova");

		// De volta ao select, já com a instituição criada escolhida.
		expect(await institutionSelect(dialog)).toHaveTextContent("Escola Nova");
		expect(requestsTo(fetchMock, CREATE_INSTITUTION_ROUTE)[0].body).toEqual({
			name: "Escola Nova",
		});
		expect(requestsTo(fetchMock, INSTITUTIONS_ROUTE)).toHaveLength(2);

		await user.click(within(dialog).getByRole("button", { name: "Vincular" }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, LINK_TO_NEW)).toHaveLength(1);
		expect(
			await screen.findByText(
				"Vínculo de Bia Barros com Escola Nova registrado.",
			),
		).toBeInTheDocument();
	});

	it("sem nenhuma instituição, abre direto no cadastro e segue para o vínculo", async () => {
		const { fetchMock } = openTeachersPage({
			...teachersList,
			...institutionsBackend([]),
			[LINK_TO_NEW]: () => jsonResponse(201, { id: "m-1" }),
		});
		const { user, dialog } = await openLinkDialog();

		expect(
			await within(dialog).findByText(
				"Nenhuma instituição ativa. Cadastre uma para fazer o vínculo.",
			),
		).toBeInTheDocument();
		expect(within(dialog).queryByRole("combobox")).not.toBeInTheDocument();
		// Não há lista para a qual voltar.
		expect(
			within(dialog).queryByRole("button", {
				name: "Escolher instituição existente",
			}),
		).not.toBeInTheDocument();

		await createInstitution(user, dialog, "Escola Nova");

		expect(await institutionSelect(dialog)).toHaveTextContent("Escola Nova");
		await user.click(within(dialog).getByRole("button", { name: "Vincular" }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, LINK_TO_NEW)[0].body).toEqual({
			email: "bia@escola.com",
			name: "Bia Barros",
		});
	});

	it("trava o envio enquanto cadastra a instituição", async () => {
		const pendingCreate = deferredResponse();
		openTeachersPage({
			...teachersList,
			...institutionsList([SCHOOL_A]),
			[CREATE_INSTITUTION_ROUTE]: () => pendingCreate.promise,
		});
		const { user, dialog } = await openLinkDialog();
		await user.click(
			await within(dialog).findByRole("button", {
				name: "Cadastrar nova instituição",
			}),
		);

		await createInstitution(user, dialog, "Escola Nova");

		expect(
			await within(dialog).findByRole("button", { name: "Cadastrando…" }),
		).toBeDisabled();
		expect(
			within(dialog).getByRole("button", {
				name: "Escolher instituição existente",
			}),
		).toBeDisabled();
		await user.keyboard("{Escape}");
		expect(dialog).toBeInTheDocument();

		pendingCreate.resolve(jsonResponse(201, NEW_SCHOOL));
		await institutionSelect(dialog);
	});

	it("leva o erro de details para o campo do nome da instituição", async () => {
		openTeachersPage({
			...teachersList,
			...institutionsList([SCHOOL_A]),
			[CREATE_INSTITUTION_ROUTE]: () =>
				errorResponse(400, "VALIDATION", "Dados inválidos.", {
					name: [
						"Certifique-se de que este campo não tenha mais de 200 caracteres.",
					],
				}),
		});
		const { user, dialog } = await openLinkDialog();
		await user.click(
			await within(dialog).findByRole("button", {
				name: "Cadastrar nova instituição",
			}),
		);

		await createInstitution(user, dialog, "Escola Nova");

		const message = await within(dialog).findByText(
			"Certifique-se de que este campo não tenha mais de 200 caracteres.",
		);
		const nameInput = within(dialog).getByLabelText("Nome da nova instituição");
		expect(nameInput).toHaveAttribute("aria-invalid", "true");
		expect(nameInput).toHaveAttribute("aria-describedby", message.id);
	});

	it("valida o nome no cliente e permite voltar ao select sem cadastrar", async () => {
		const { fetchMock } = openTeachersPage({
			...teachersList,
			...institutionsList([SCHOOL_A]),
		});
		const { user, dialog } = await openLinkDialog();
		await user.click(
			await within(dialog).findByRole("button", {
				name: "Cadastrar nova instituição",
			}),
		);

		await user.click(
			within(dialog).getByRole("button", { name: "Cadastrar instituição" }),
		);
		expect(
			await within(dialog).findByText("Informe o nome da instituição."),
		).toBeVisible();

		await user.click(
			within(dialog).getByRole("button", {
				name: "Escolher instituição existente",
			}),
		);

		expect(await institutionSelect(dialog)).toHaveTextContent(
			"Selecione uma instituição",
		);
		expect(requestsTo(fetchMock, CREATE_INSTITUTION_ROUTE)).toHaveLength(0);
	});

	it("se a resposta não trouxer o id, volta ao select sem escolha para o admin selecionar", async () => {
		openTeachersPage({
			...teachersList,
			...institutionsBackend([SCHOOL_A]),
			// Formato que o schema OpenAPI descreve: só o nome.
			[CREATE_INSTITUTION_ROUTE]: () =>
				jsonResponse(201, { name: "Escola Nova" }),
		});
		const { user, dialog } = await openLinkDialog();
		await user.click(
			await within(dialog).findByRole("button", {
				name: "Cadastrar nova instituição",
			}),
		);

		await createInstitution(user, dialog, "Escola Nova");

		expect(await institutionSelect(dialog)).toHaveTextContent(
			"Selecione uma instituição",
		);
	});

	it("mantém o formulário se a lista não puder ser recarregada depois do cadastro", async () => {
		let listRequests = 0;
		openTeachersPage({
			...teachersList,
			[INSTITUTIONS_ROUTE]: () => {
				listRequests += 1;
				return listRequests === 1
					? jsonResponse(200, pageOf([SCHOOL_A]))
					: errorResponse(403, "FORBIDDEN", "Você não tem permissão.");
			},
			[CREATE_INSTITUTION_ROUTE]: () => jsonResponse(201, NEW_SCHOOL),
		});
		const { user, dialog } = await openLinkDialog();
		await user.click(
			await within(dialog).findByRole("button", {
				name: "Cadastrar nova instituição",
			}),
		);

		await createInstitution(user, dialog, "Escola Nova");

		// A lista antiga segue utilizável; o erro de recarga não derruba o diálogo.
		await institutionSelect(dialog);
		expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
		expect(
			within(dialog).queryByRole("button", { name: "Tentar novamente" }),
		).not.toBeInTheDocument();
	});
});
