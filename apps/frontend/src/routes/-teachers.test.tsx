import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
	deferredResponse,
	errorResponse,
	jsonResponse,
	requestsTo,
} from "#/test/http";
import { openTeachersPage, teacherRow } from "#/test/open-teachers-page";
import {
	ACTIVE_TEACHER,
	CREATE_TEACHER_ROUTE,
	INACTIVE_TEACHER,
	pageOf,
	TEACHERS_ROUTE,
	updateTeacherRoute,
} from "#/test/teacher-fixtures";

vi.mock("@tanstack/react-devtools", () => ({ TanStackDevtools: () => null }));

const TWO_TEACHERS = pageOf([ACTIVE_TEACHER, INACTIVE_TEACHER]);
const UPDATE_ACTIVE = updateTeacherRoute(ACTIVE_TEACHER.id);
const UPDATE_INACTIVE = updateTeacherRoute(INACTIVE_TEACHER.id);

function listOf(page = TWO_TEACHERS) {
	return { [TEACHERS_ROUTE]: () => jsonResponse(200, page) };
}

describe("rota /teachers — lista", () => {
	it("mostra o cabeçalho com o botão de cadastro e o cartão da lista", async () => {
		openTeachersPage(listOf());

		const main = await screen.findByRole("main");
		expect(
			within(main).getByRole("heading", { level: 1, name: "Professores" }),
		).toBeInTheDocument();
		expect(
			within(main).getByRole("button", { name: "Cadastrar professor" }),
		).toBeInTheDocument();
		expect(
			await within(main).findByRole("heading", {
				level: 2,
				name: "Lista de professores",
			}),
		).toBeInTheDocument();
	});

	it("lista os professores com status em texto, data pt-BR e ações", async () => {
		const { fetchMock } = openTeachersPage(listOf());

		const table = await screen.findByRole("table", {
			name: "Lista de professores",
		});
		expect(
			within(table)
				.getAllByRole("columnheader")
				.map((header) => header.textContent),
		).toEqual(["Nome", "E-mail", "Status", "Criado em", "Ações"]);

		const activeRow = await teacherRow("Bia Barros");
		expect(within(activeRow).getByText("bia@escola.com")).toBeInTheDocument();
		expect(within(activeRow).getByText("Ativo")).toBeInTheDocument();
		expect(within(activeRow).getByText("05/03/2026")).toBeInTheDocument();
		for (const name of [
			"Editar Bia Barros",
			"Vincular Bia Barros a uma instituição",
			"Desativar Bia Barros",
		]) {
			expect(within(activeRow).getByRole("button", { name })).toBeEnabled();
		}

		const [request] = requestsTo(fetchMock, TEACHERS_ROUTE);
		expect(request.url.searchParams.get("page")).toBe("1");
		expect(request.url.searchParams.get("page_size")).toBe("20");
	});

	it("professor inativo aparece como Inativo e sem a ação de desativar", async () => {
		openTeachersPage(listOf());

		const inactiveRow = await teacherRow("Caio Costa");
		expect(within(inactiveRow).getByText("Inativo")).toBeInTheDocument();
		expect(
			within(inactiveRow).getByRole("button", { name: "Editar Caio Costa" }),
		).toBeInTheDocument();
		expect(
			within(inactiveRow).queryByRole("button", { name: /Desativar/ }),
		).not.toBeInTheDocument();
	});

	it("enquanto carrega, mostra o skeleton da tabela", async () => {
		const pendingList = deferredResponse();
		openTeachersPage({ [TEACHERS_ROUTE]: () => pendingList.promise });

		expect(
			await screen.findByText("Carregando professores…"),
		).toBeInTheDocument();
		const main = screen.getByRole("main");
		// Cinco linhas de cinco colunas.
		expect(main.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(25);
		expect(screen.getAllByRole("columnheader")).toHaveLength(5);

		pendingList.resolve(jsonResponse(200, TWO_TEACHERS));

		await teacherRow("Bia Barros");
		expect(main.querySelector('[data-slot="skeleton"]')).toBeNull();
		expect(screen.queryByText("Carregando professores…")).toBeNull();
	});

	it("sem professores, diz o que não existe e como criar", async () => {
		openTeachersPage(listOf(pageOf([])));

		expect(
			await screen.findByText(
				'Nenhum professor cadastrado ainda. Use "Cadastrar professor" para criar a primeira conta.',
			),
		).toBeInTheDocument();
		expect(screen.queryByRole("navigation", { name: "Paginação" })).toBeNull();
	});

	it("em erro, mostra a mensagem do backend e busca de novo ao tentar novamente", async () => {
		let attempts = 0;
		const { fetchMock } = openTeachersPage({
			[TEACHERS_ROUTE]: () => {
				attempts += 1;
				return attempts === 1
					? errorResponse(403, "FORBIDDEN", "Você não tem permissão.")
					: jsonResponse(200, TWO_TEACHERS);
			},
		});
		const user = userEvent.setup();

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Você não tem permissão.",
		);
		expect(
			screen.getByRole("heading", { name: "Lista de professores" }),
		).toBeInTheDocument();
		expect(screen.queryByRole("table")).not.toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Tentar novamente" }));

		await teacherRow("Bia Barros");
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		expect(requestsTo(fetchMock, TEACHERS_ROUTE)).toHaveLength(2);
	});
});

describe("rota /teachers — paginação no servidor", () => {
	it("pede a próxima página ao backend e mantém a anterior visível enquanto carrega", async () => {
		const pendingSecondPage = deferredResponse();
		const { fetchMock, router } = openTeachersPage({
			[TEACHERS_ROUTE]: ({ url }) =>
				url.searchParams.get("page") === "1"
					? jsonResponse(200, pageOf([ACTIVE_TEACHER], 45))
					: pendingSecondPage.promise,
		});
		const user = userEvent.setup();

		await teacherRow("Bia Barros");
		const pagination = screen.getByRole("navigation", { name: "Paginação" });
		expect(within(pagination).getByText("Página 1 de 3")).toBeInTheDocument();
		expect(
			within(pagination).getByRole("button", { name: "Anterior" }),
		).toBeDisabled();

		await user.click(
			within(pagination).getByRole("button", { name: "Próxima" }),
		);

		expect(await screen.findByText("Atualizando a lista…")).toBeInTheDocument();
		// A página anterior continua na tela: a tabela não some nem pula.
		expect(await teacherRow("Bia Barros")).toBeInTheDocument();
		expect(router.state.location.search).toEqual({ page: 2 });

		pendingSecondPage.resolve(
			jsonResponse(200, pageOf([INACTIVE_TEACHER], 45)),
		);

		await teacherRow("Caio Costa");
		expect(screen.queryByText("Bia Barros")).not.toBeInTheDocument();
		expect(screen.getByText("Página 2 de 3")).toBeInTheDocument();
		const requests = requestsTo(fetchMock, TEACHERS_ROUTE);
		expect(requests.map(({ url }) => url.searchParams.get("page"))).toEqual([
			"1",
			"2",
		]);
	});

	it("abre direto na página da URL e volta à primeira sem deixar page na URL", async () => {
		const { fetchMock, router } = openTeachersPage(
			listOf(pageOf([ACTIVE_TEACHER], 45)),
			"/teachers?page=2",
		);
		const user = userEvent.setup();

		expect(await screen.findByText("Página 2 de 3")).toBeInTheDocument();
		expect(
			requestsTo(fetchMock, TEACHERS_ROUTE)[0].url.searchParams.get("page"),
		).toBe("2");

		await user.click(screen.getByRole("button", { name: "Anterior" }));

		expect(await screen.findByText("Página 1 de 3")).toBeInTheDocument();
		expect(router.state.location.search).toEqual({});
	});

	it("page inválida na URL cai na primeira página", async () => {
		const { fetchMock } = openTeachersPage(listOf(), "/teachers?page=abc");

		await teacherRow("Bia Barros");
		expect(
			requestsTo(fetchMock, TEACHERS_ROUTE)[0].url.searchParams.get("page"),
		).toBe("1");
	});
});

async function openCreateDialog() {
	const user = userEvent.setup();
	await teacherRow("Bia Barros");
	await user.click(screen.getByRole("button", { name: "Cadastrar professor" }));
	const dialog = await screen.findByRole("dialog", {
		name: "Cadastrar professor",
	});
	return { user, dialog };
}

async function fillCreateForm(
	user: ReturnType<typeof userEvent.setup>,
	dialog: HTMLElement,
) {
	await user.type(within(dialog).getByLabelText("Nome completo"), "Dani Dias");
	await user.type(within(dialog).getByLabelText("E-mail"), "dani@escola.com");
	await user.click(
		within(dialog).getByRole("button", { name: "Salvar alterações" }),
	);
}

describe("rota /teachers — cadastrar", () => {
	it("valida o óbvio no cliente sem chamar o backend", async () => {
		const { fetchMock } = openTeachersPage(listOf());
		const { user, dialog } = await openCreateDialog();

		await user.click(
			within(dialog).getByRole("button", { name: "Salvar alterações" }),
		);

		expect(await within(dialog).findByText("Informe o nome.")).toBeVisible();
		expect(within(dialog).getByText("Informe um e-mail válido.")).toBeVisible();
		expect(within(dialog).getByLabelText("Nome completo")).toHaveAttribute(
			"aria-invalid",
			"true",
		);
		expect(requestsTo(fetchMock, CREATE_TEACHER_ROUTE)).toHaveLength(0);
	});

	it("trava o envio enquanto salva, fecha o diálogo e mostra a lista atualizada", async () => {
		const pendingCreate = deferredResponse();
		let created = false;
		const { fetchMock } = openTeachersPage({
			[TEACHERS_ROUTE]: () =>
				jsonResponse(
					200,
					created
						? pageOf([
								{ ...ACTIVE_TEACHER, id: "new-id", name: "Dani Dias" },
								ACTIVE_TEACHER,
							])
						: pageOf([ACTIVE_TEACHER]),
				),
			[CREATE_TEACHER_ROUTE]: () => pendingCreate.promise,
		});
		const { user, dialog } = await openCreateDialog();

		await fillCreateForm(user, dialog);

		expect(
			await within(dialog).findByRole("button", { name: "Salvando…" }),
		).toBeDisabled();
		expect(
			within(dialog).getByRole("button", { name: "Cancelar" }),
		).toBeDisabled();
		// Esc não fecha no meio do envio: o resultado ficaria sem ser visto.
		await user.keyboard("{Escape}");
		expect(dialog).toBeInTheDocument();

		created = true;
		pendingCreate.resolve(jsonResponse(201, ACTIVE_TEACHER));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(await teacherRow("Dani Dias")).toBeInTheDocument();
		expect(
			screen.getByText(
				"Professor Dani Dias cadastrado. Enviamos para dani@escola.com o link para definir a senha.",
			),
		).toBeInTheDocument();
		expect(requestsTo(fetchMock, CREATE_TEACHER_ROUTE)[0].body).toEqual({
			name: "Dani Dias",
			email: "dani@escola.com",
		});
		expect(requestsTo(fetchMock, TEACHERS_ROUTE)).toHaveLength(2);
	});

	it("leva o erro de details do backend para o campo certo", async () => {
		openTeachersPage({
			...listOf(),
			[CREATE_TEACHER_ROUTE]: () =>
				errorResponse(400, "VALIDATION", "Dados inválidos.", {
					email: ["Insira um endereço de e-mail válido."],
				}),
		});
		const { user, dialog } = await openCreateDialog();

		await fillCreateForm(user, dialog);

		const message = await within(dialog).findByText(
			"Insira um endereço de e-mail válido.",
		);
		const emailInput = within(dialog).getByLabelText("E-mail");
		expect(emailInput).toHaveAttribute("aria-invalid", "true");
		expect(emailInput).toHaveAttribute("aria-describedby", message.id);
		expect(within(dialog).queryByRole("alert")).not.toBeInTheDocument();
		expect(
			within(dialog).getByRole("button", { name: "Salvar alterações" }),
		).toBeEnabled();
	});

	it("mostra erro sem details como alerta acima do formulário", async () => {
		openTeachersPage({
			...listOf(),
			[CREATE_TEACHER_ROUTE]: () =>
				errorResponse(
					429,
					"RATE_LIMITED",
					"Muitas requisições. Tente novamente mais tarde.",
				),
		});
		const { user, dialog } = await openCreateDialog();

		await fillCreateForm(user, dialog);

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(
			"Muitas requisições. Tente novamente mais tarde.",
		);
		expect(within(dialog).getByLabelText("E-mail")).toHaveAttribute(
			"aria-invalid",
			"false",
		);
	});

	it("cancelar fecha sem salvar e limpa o que foi digitado", async () => {
		const { fetchMock } = openTeachersPage(listOf());
		const { user, dialog } = await openCreateDialog();

		await user.type(within(dialog).getByLabelText("Nome completo"), "Dani");
		await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, CREATE_TEACHER_ROUTE)).toHaveLength(0);
		// O foco volta a quem abriu o diálogo.
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: "Cadastrar professor" }),
			).toHaveFocus(),
		);

		await user.click(
			screen.getByRole("button", { name: "Cadastrar professor" }),
		);
		expect(await screen.findByLabelText("Nome completo")).toHaveValue("");
	});
});

describe("rota /teachers — fechar diálogo sem salvar", () => {
	it("o botão Fechar encerra o cadastro sem chamar o backend", async () => {
		const { fetchMock } = openTeachersPage(listOf());
		const { user, dialog } = await openCreateDialog();

		await user.click(within(dialog).getByRole("button", { name: "Fechar" }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, CREATE_TEACHER_ROUTE)).toHaveLength(0);
	});

	it("Esc encerra a edição e devolve o foco à ação da linha", async () => {
		const { fetchMock } = openTeachersPage(listOf());
		const { user, dialog } = await openRowDialog(
			"Editar Bia Barros",
			"Editar professor",
		);

		await user.keyboard("{Escape}");

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		await waitFor(() =>
			expect(
				screen.getByRole("button", { name: "Editar Bia Barros" }),
			).toHaveFocus(),
		);
		expect(requestsTo(fetchMock, UPDATE_ACTIVE)).toHaveLength(0);
	});
});

async function openRowDialog(buttonName: string, dialogName: string) {
	const user = userEvent.setup();
	await user.click(await screen.findByRole("button", { name: buttonName }));
	const dialog = await screen.findByRole(
		dialogName === "Desativar professor" ? "alertdialog" : "dialog",
		{ name: dialogName },
	);
	return { user, dialog };
}

describe("rota /teachers — editar", () => {
	it("abre com os dados atuais e o e-mail só informado, não editável", async () => {
		openTeachersPage(listOf());

		const { dialog } = await openRowDialog(
			"Editar Bia Barros",
			"Editar professor",
		);

		expect(within(dialog).getByLabelText("Nome completo")).toHaveValue(
			"Bia Barros",
		);
		expect(
			within(dialog).getByRole("combobox", { name: "Status" }),
		).toHaveTextContent("Ativo");
		expect(dialog).toHaveAccessibleDescription(
			"Conta bia@escola.com. O e-mail não pode ser alterado.",
		);
		expect(within(dialog).queryByLabelText("E-mail")).not.toBeInTheDocument();
	});

	it("salva o nome novo e reativa um professor inativo", async () => {
		let saved = false;
		const { fetchMock } = openTeachersPage({
			[TEACHERS_ROUTE]: () =>
				jsonResponse(
					200,
					pageOf([
						saved
							? { ...INACTIVE_TEACHER, name: "Caio Castro", is_active: true }
							: INACTIVE_TEACHER,
					]),
				),
			[UPDATE_INACTIVE]: () => {
				saved = true;
				return jsonResponse(200, { name: "Caio Castro", is_active: true });
			},
		});
		const { user, dialog } = await openRowDialog(
			"Editar Caio Costa",
			"Editar professor",
		);

		const nameInput = within(dialog).getByLabelText("Nome completo");
		await user.clear(nameInput);
		await user.type(nameInput, "Caio Castro");
		await user.click(within(dialog).getByRole("combobox", { name: "Status" }));
		await user.click(await screen.findByRole("option", { name: "Ativo" }));
		await user.click(
			within(dialog).getByRole("button", { name: "Salvar alterações" }),
		);

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, UPDATE_INACTIVE)[0].body).toEqual({
			name: "Caio Castro",
			is_active: true,
		});
		const row = await teacherRow("Caio Castro");
		expect(within(row).getByText("Ativo")).toBeInTheDocument();
		expect(
			screen.getByText("Dados de Caio Castro atualizados."),
		).toBeInTheDocument();
	});

	it("desativa pela edição ao trocar o status para Inativo", async () => {
		const { fetchMock } = openTeachersPage({
			...listOf(),
			[UPDATE_ACTIVE]: () => jsonResponse(200, { is_active: false }),
		});
		const { user, dialog } = await openRowDialog(
			"Editar Bia Barros",
			"Editar professor",
		);

		await user.click(within(dialog).getByRole("combobox", { name: "Status" }));
		await user.click(await screen.findByRole("option", { name: "Inativo" }));
		await user.click(
			within(dialog).getByRole("button", { name: "Salvar alterações" }),
		);

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, UPDATE_ACTIVE)[0].body).toEqual({
			name: "Bia Barros",
			is_active: false,
		});
	});

	it("leva o erro de details para o campo e não fecha", async () => {
		openTeachersPage({
			...listOf(),
			[UPDATE_ACTIVE]: () =>
				errorResponse(400, "VALIDATION", "Dados inválidos.", {
					name: [
						"Certifique-se de que este campo não tenha mais de 150 caracteres.",
					],
				}),
		});
		const { user, dialog } = await openRowDialog(
			"Editar Bia Barros",
			"Editar professor",
		);

		await user.click(
			within(dialog).getByRole("button", { name: "Salvar alterações" }),
		);

		expect(
			await within(dialog).findByText(
				"Certifique-se de que este campo não tenha mais de 150 caracteres.",
			),
		).toBeVisible();
		expect(within(dialog).getByLabelText("Nome completo")).toHaveAttribute(
			"aria-invalid",
			"true",
		);
	});

	it("professor que deixou de existir vira alerta de não encontrado", async () => {
		openTeachersPage({
			...listOf(),
			[UPDATE_ACTIVE]: () =>
				errorResponse(404, "NOT_FOUND", "Recurso não encontrado."),
		});
		const { user, dialog } = await openRowDialog(
			"Editar Bia Barros",
			"Editar professor",
		);

		await user.click(
			within(dialog).getByRole("button", { name: "Salvar alterações" }),
		);

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(
			"Recurso não encontrado.",
		);
	});

	it("não fecha com Esc durante o envio e fecha depois de cancelar", async () => {
		const pendingUpdate = deferredResponse();
		openTeachersPage({
			...listOf(),
			[UPDATE_ACTIVE]: () => pendingUpdate.promise,
		});
		const { user, dialog } = await openRowDialog(
			"Editar Bia Barros",
			"Editar professor",
		);

		await user.click(
			within(dialog).getByRole("button", { name: "Salvar alterações" }),
		);
		await within(dialog).findByRole("button", { name: "Salvando…" });
		await user.keyboard("{Escape}");
		expect(dialog).toBeInTheDocument();

		pendingUpdate.resolve(
			errorResponse(500, "INTERNAL_ERROR", "Erro interno do servidor."),
		);
		await within(dialog).findByRole("alert");
		await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
	});
});

describe("rota /teachers — desativar", () => {
	it("pede confirmação com o nome do professor antes de desativar", async () => {
		const { fetchMock } = openTeachersPage(listOf());

		const { user, dialog } = await openRowDialog(
			"Desativar Bia Barros",
			"Desativar professor",
		);

		expect(dialog).toHaveAccessibleDescription(
			"Bia Barros (bia@escola.com) perderá o acesso à plataforma. A conta pode ser reativada depois, pela edição.",
		);
		expect(requestsTo(fetchMock, UPDATE_ACTIVE)).toHaveLength(0);

		await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		expect(requestsTo(fetchMock, UPDATE_ACTIVE)).toHaveLength(0);
	});

	it("envia is_active false, trava o botão durante o envio e atualiza a lista", async () => {
		const pendingUpdate = deferredResponse();
		let deactivated = false;
		const { fetchMock } = openTeachersPage({
			[TEACHERS_ROUTE]: () =>
				jsonResponse(
					200,
					pageOf([
						deactivated
							? { ...ACTIVE_TEACHER, is_active: false }
							: ACTIVE_TEACHER,
					]),
				),
			[UPDATE_ACTIVE]: () => pendingUpdate.promise,
		});
		const { user, dialog } = await openRowDialog(
			"Desativar Bia Barros",
			"Desativar professor",
		);

		await user.click(within(dialog).getByRole("button", { name: "Desativar" }));

		expect(
			await within(dialog).findByRole("button", { name: "Desativando…" }),
		).toBeDisabled();
		expect(requestsTo(fetchMock, UPDATE_ACTIVE)[0].body).toEqual({
			is_active: false,
		});

		deactivated = true;
		pendingUpdate.resolve(jsonResponse(200, { is_active: false }));

		await waitFor(() => expect(dialog).not.toBeInTheDocument());
		const row = await teacherRow("Bia Barros");
		expect(await within(row).findByText("Inativo")).toBeInTheDocument();
		expect(
			screen.getByText("Professor Bia Barros desativado."),
		).toBeInTheDocument();
	});

	it("em erro, mantém a confirmação aberta com a mensagem do backend", async () => {
		openTeachersPage({
			...listOf(),
			[UPDATE_ACTIVE]: () =>
				errorResponse(500, "INTERNAL_ERROR", "Erro interno do servidor."),
		});
		const { user, dialog } = await openRowDialog(
			"Desativar Bia Barros",
			"Desativar professor",
		);

		await user.click(within(dialog).getByRole("button", { name: "Desativar" }));

		expect(await within(dialog).findByRole("alert")).toHaveTextContent(
			"Erro interno do servidor.",
		);
		expect(
			within(dialog).getByRole("button", { name: "Desativar" }),
		).toBeEnabled();
	});

	it("a confirmação de uma ação some ao abrir o próximo diálogo", async () => {
		openTeachersPage({
			...listOf(),
			[UPDATE_ACTIVE]: () => jsonResponse(200, { is_active: false }),
		});
		const { user, dialog } = await openRowDialog(
			"Desativar Bia Barros",
			"Desativar professor",
		);
		await user.click(within(dialog).getByRole("button", { name: "Desativar" }));
		await screen.findByText("Professor Bia Barros desativado.");

		await user.click(
			screen.getByRole("button", { name: "Cadastrar professor" }),
		);
		await screen.findByRole("dialog", { name: "Cadastrar professor" });

		expect(
			screen.queryByText("Professor Bia Barros desativado."),
		).not.toBeInTheDocument();
	});
});
