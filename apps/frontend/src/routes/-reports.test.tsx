import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultReportPeriod } from "#/lib/report-period";
import {
	deferredResponse,
	errorResponse,
	jsonResponse,
	requestsTo,
} from "#/test/http";
import { openAdminPage, type RouteHandlers } from "#/test/open-admin-page";
import {
	BUSY_TEACHER,
	EMPTY_LESSON_PLAN_REPORT,
	IDLE_TEACHER,
	LESSON_PLAN_EXPORT_ROUTE,
	LESSON_PLAN_REPORT,
	LESSON_PLAN_REPORT_ROUTE,
	TEACHER_EXPORT_ROUTE,
	TEACHER_USAGE_ROUTE,
} from "#/test/report-fixtures";
import {
	INSTITUTIONS_ROUTE,
	pageOf,
	SCHOOL_A,
	SCHOOL_B,
} from "#/test/teacher-fixtures";

vi.mock("@tanstack/react-devtools", () => ({ TanStackDevtools: () => null }));

const MARCH = "/reports?start=2026-03-01&end=2026-03-31";

function reportsBackend(overrides: RouteHandlers = {}): RouteHandlers {
	return {
		[INSTITUTIONS_ROUTE]: () => jsonResponse(200, pageOf([SCHOOL_A, SCHOOL_B])),
		[LESSON_PLAN_REPORT_ROUTE]: () => jsonResponse(200, LESSON_PLAN_REPORT),
		[TEACHER_USAGE_ROUTE]: () =>
			jsonResponse(200, pageOf([BUSY_TEACHER, IDLE_TEACHER])),
		...overrides,
	};
}

function openReports(handlers: RouteHandlers, path = MARCH) {
	return openAdminPage(handlers, path);
}

function statCard(name: string) {
	return screen.findByRole("article", { name });
}

function teacherRow(name: string) {
	return screen.findByRole("row", { name: new RegExp(name) });
}

function filtersOf(request: { url: URL }) {
	const params = request.url.searchParams;
	return {
		start_date: params.get("start_date"),
		end_date: params.get("end_date"),
		institution: params.get("institution"),
	};
}

describe("rota /reports — filtros", () => {
	it("sem filtro na URL, usa os últimos 30 dias e todas as instituições", async () => {
		const { fetchMock } = openReports(reportsBackend(), "/reports");
		const period = defaultReportPeriod();

		expect(
			await screen.findByRole("heading", { level: 1, name: "Relatórios" }),
		).toBeInTheDocument();
		expect(screen.getByLabelText("Data inicial")).toHaveValue(period.startDate);
		expect(screen.getByLabelText("Data final")).toHaveValue(period.endDate);
		expect(
			screen.getByRole("combobox", { name: "Instituição" }),
		).toHaveTextContent("Todas as instituições");
		await statCard("Planos gerados");
		for (const route of [LESSON_PLAN_REPORT_ROUTE, TEACHER_USAGE_ROUTE]) {
			expect(filtersOf(requestsTo(fetchMock, route)[0])).toEqual({
				start_date: period.startDate,
				end_date: period.endDate,
				institution: null,
			});
		}
	});

	it("trocar a instituição refaz os relatórios e volta à primeira página", async () => {
		const { fetchMock, router } = openReports(
			reportsBackend(),
			`${MARCH}&page=2`,
		);
		const user = userEvent.setup();
		await statCard("Planos gerados");

		await user.click(screen.getByRole("combobox", { name: "Instituição" }));
		await user.click(
			await screen.findByRole("option", { name: "Escola Boa Vista" }),
		);

		await waitFor(() =>
			expect(
				requestsTo(fetchMock, LESSON_PLAN_REPORT_ROUTE)
					.at(-1)
					?.url.searchParams.get("institution"),
			).toBe(SCHOOL_B.id),
		);
		expect(router.state.location.search).toEqual({
			start: "2026-03-01",
			end: "2026-03-31",
			institution: SCHOOL_B.id,
		});
		const lastTeachers = requestsTo(fetchMock, TEACHER_USAGE_ROUTE).at(-1);
		expect(lastTeachers?.url.searchParams.get("page")).toBe("1");

		await user.click(screen.getByRole("combobox", { name: "Instituição" }));
		await user.click(
			await screen.findByRole("option", { name: "Todas as instituições" }),
		);
		await waitFor(() =>
			expect(router.state.location.search).toEqual({
				start: "2026-03-01",
				end: "2026-03-31",
			}),
		);
	});

	it("muda a data inicial pela URL", async () => {
		const { fetchMock, router } = openReports(reportsBackend());
		await statCard("Planos gerados");

		// O jsdom não digita em `type="date"`: o seletor entrega o valor inteiro.
		fireEvent.change(screen.getByLabelText("Data inicial"), {
			target: { value: "2026-02-01" },
		});

		await waitFor(() =>
			expect(router.state.location.search).toMatchObject({
				start: "2026-02-01",
			}),
		);
		await waitFor(() =>
			expect(
				requestsTo(fetchMock, LESSON_PLAN_REPORT_ROUTE)
					.at(-1)
					?.url.searchParams.get("start_date"),
			).toBe("2026-02-01"),
		);
	});

	it("data final antes da inicial avisa no campo e não busca nem exporta", async () => {
		const { fetchMock } = openReports(
			reportsBackend(),
			"/reports?start=2026-03-31&end=2026-03-01",
		);

		const message = await screen.findByText(
			"A data final deve ser igual ou posterior à inicial.",
		);
		const end = screen.getByLabelText("Data final");
		expect(end).toHaveAttribute("aria-invalid", "true");
		expect(end).toHaveAttribute("aria-describedby", message.id);
		expect(
			screen.getAllByText("Corrija o período para ver o relatório."),
		).toHaveLength(2);
		for (const name of [
			"Exportar planos de aula em CSV",
			"Exportar planos de aula em Excel",
			"Exportar uso por professor em CSV",
			"Exportar uso por professor em Excel",
		]) {
			expect(screen.getByRole("button", { name })).toBeDisabled();
		}
		expect(requestsTo(fetchMock, LESSON_PLAN_REPORT_ROUTE)).toHaveLength(0);
		expect(requestsTo(fetchMock, TEACHER_USAGE_ROUTE)).toHaveLength(0);
	});

	it("filtro inválido na URL cai no padrão", async () => {
		const { fetchMock } = openReports(
			reportsBackend(),
			"/reports?start=ontem&institution=nao-e-uuid",
		);

		await statCard("Planos gerados");
		const [request] = requestsTo(fetchMock, LESSON_PLAN_REPORT_ROUTE);
		expect(filtersOf(request)).toMatchObject({
			start_date: defaultReportPeriod().startDate,
			institution: null,
		});
	});
});

describe("rota /reports — planos de aula", () => {
	it("mostra os números formatados e os recortes por disciplina e série", async () => {
		openReports(reportsBackend());

		const region = await screen.findByRole("region", {
			name: "Planos de aula",
		});
		expect(
			within(await statCard("Planos gerados")).getByText("1.234"),
		).toBeInTheDocument();
		expect(
			within(await statCard("Planos gerados")).getByText(
				"34 ainda em geração.",
			),
		).toBeInTheDocument();
		expect(
			within(await statCard("Concluídos")).getByText("1.000"),
		).toBeVisible();
		expect(within(await statCard("Com erro")).getByText("200")).toBeVisible();
		expect(
			within(await statCard("Taxa de sucesso")).getByText("81%"),
		).toBeVisible();
		expect(
			within(await statCard("Tempo médio de geração")).getByText("1 min 15 s"),
		).toBeVisible();
		expect(
			within(region).getByRole("heading", { level: 3, name: "Planos gerados" }),
		).toBeInTheDocument();

		const subjects = within(region).getByRole("table", {
			name: "Por disciplina",
		});
		expect(
			within(subjects)
				.getAllByRole("row")
				.map((row) => row.textContent),
		).toEqual([
			"DisciplinaPlanosConcluídos",
			"Matemática800700",
			"História434300",
		]);
		const grades = within(region).getByRole("table", { name: "Por série" });
		expect(within(grades).getByText("7º ano")).toBeInTheDocument();
	});

	it("sem planos no período, mostra zeros, traço no tempo e tabelas vazias", async () => {
		openReports(
			reportsBackend({
				[LESSON_PLAN_REPORT_ROUTE]: () =>
					jsonResponse(200, EMPTY_LESSON_PLAN_REPORT),
			}),
		);

		expect(
			within(await statCard("Tempo médio de geração")).getByText("—"),
		).toBeVisible();
		expect(screen.getAllByText("Nenhum plano no período.")).toHaveLength(2);
		expect(
			within(await statCard("Taxa de aprovação")).getByText("—"),
		).toBeVisible();
		expect(screen.getByText("Nenhuma avaliação no período.")).toBeVisible();
	});

	it("mostra a aprovação por versão do prompt e modelo", async () => {
		openReports(reportsBackend());

		expect(
			within(await statCard("Taxa de aprovação")).getByText(/8 bons e 2 ruins/),
		).toBeVisible();
		const table = screen.getByRole("table", {
			name: "Aprovação por prompt e modelo",
		});
		const row = within(table).getByRole("row", { name: /v2/ });
		expect(within(row).getByText("qwen-plus")).toBeVisible();
		expect(within(row).getByRole("cell", { name: "10" })).toBeVisible();
	});

	it("enquanto carrega, mostra os cartões vazios", async () => {
		const pending = deferredResponse();
		openReports(
			reportsBackend({ [LESSON_PLAN_REPORT_ROUTE]: () => pending.promise }),
		);

		expect(
			await screen.findByText("Carregando relatório de planos…"),
		).toBeInTheDocument();

		pending.resolve(jsonResponse(200, LESSON_PLAN_REPORT));

		await statCard("Planos gerados");
		expect(screen.queryByText("Carregando relatório de planos…")).toBeNull();
	});

	it("em erro, mostra a mensagem e busca de novo ao tentar novamente", async () => {
		let attempts = 0;
		const { fetchMock } = openReports(
			reportsBackend({
				[LESSON_PLAN_REPORT_ROUTE]: () => {
					attempts += 1;
					return attempts === 1
						? errorResponse(403, "FORBIDDEN", "Você não tem permissão.")
						: jsonResponse(200, LESSON_PLAN_REPORT);
				},
			}),
		);
		const user = userEvent.setup();

		const region = await screen.findByRole("region", {
			name: "Planos de aula",
		});
		expect(await within(region).findByRole("alert")).toHaveTextContent(
			"Você não tem permissão.",
		);
		await user.click(
			within(region).getByRole("button", { name: "Tentar novamente" }),
		);

		await statCard("Planos gerados");
		expect(requestsTo(fetchMock, LESSON_PLAN_REPORT_ROUTE)).toHaveLength(2);
	});
});

describe("rota /reports — uso por professor", () => {
	it("lista professores com instituições, contagens e último plano", async () => {
		openReports(reportsBackend());

		const table = await screen.findByRole("table", {
			name: "Uso por professor",
		});
		expect(
			within(table)
				.getAllByRole("columnheader")
				.map((header) => header.textContent),
		).toEqual([
			"Professor",
			"E-mail",
			"Instituições",
			"Status",
			"Planos no período",
			"Concluídos",
			"Último plano",
		]);
		const busy = await teacherRow("Bia Barros");
		expect(
			within(busy).getByText("Escola Aurora, Escola Boa Vista"),
		).toBeInTheDocument();
		expect(within(busy).getByText("20/10/2026")).toBeInTheDocument();
		const idle = await teacherRow("Caio Costa");
		expect(within(idle).getByText("Nunca gerou")).toBeInTheDocument();
		expect(within(idle).getByText("Inativo")).toBeInTheDocument();
		expect(within(idle).getByText("—")).toBeInTheDocument();
	});

	it("pagina pelo servidor mantendo os filtros", async () => {
		const { fetchMock, router } = openReports(
			reportsBackend({
				[TEACHER_USAGE_ROUTE]: ({ url }) =>
					jsonResponse(
						200,
						url.searchParams.get("page") === "2"
							? pageOf([IDLE_TEACHER], 21)
							: pageOf([BUSY_TEACHER], 21),
					),
			}),
		);
		const user = userEvent.setup();

		await teacherRow("Bia Barros");
		await user.click(screen.getByRole("button", { name: "Próxima" }));

		await teacherRow("Caio Costa");
		expect(router.state.location.search).toEqual({
			start: "2026-03-01",
			end: "2026-03-31",
			page: 2,
		});
		const last = requestsTo(fetchMock, TEACHER_USAGE_ROUTE).at(-1);
		expect(last?.url.searchParams.get("start_date")).toBe("2026-03-01");
		expect(last?.url.searchParams.get("page_size")).toBe("20");
	});

	it("sem professores, diz que não há resultado", async () => {
		openReports(
			reportsBackend({
				[TEACHER_USAGE_ROUTE]: () => jsonResponse(200, pageOf([])),
			}),
		);

		expect(
			await screen.findByText("Nenhum professor encontrado com esses filtros."),
		).toBeInTheDocument();
	});

	it("em erro, mostra a mensagem e busca de novo", async () => {
		let attempts = 0;
		const { fetchMock } = openReports(
			reportsBackend({
				[TEACHER_USAGE_ROUTE]: () => {
					attempts += 1;
					return attempts === 1
						? errorResponse(403, "FORBIDDEN", "Você não tem permissão.")
						: jsonResponse(200, pageOf([BUSY_TEACHER]));
				},
			}),
		);
		const user = userEvent.setup();

		const section = await screen.findByRole("region", {
			name: "Uso por professor",
		});
		expect(await within(section).findByRole("alert")).toHaveTextContent(
			"Você não tem permissão.",
		);
		await user.click(
			within(section).getByRole("button", { name: "Tentar novamente" }),
		);

		await teacherRow("Bia Barros");
		expect(requestsTo(fetchMock, TEACHER_USAGE_ROUTE)).toHaveLength(2);
	});
});

describe("rota /reports — exportar CSV", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	function spyOnDownload() {
		const createObjectURL = vi.fn(() => "blob:relatorio");
		const revokeObjectURL = vi.fn();
		vi.stubGlobal(
			"URL",
			Object.assign(URL, { createObjectURL, revokeObjectURL }),
		);
		const click = vi
			.spyOn(HTMLAnchorElement.prototype, "click")
			.mockImplementation(() => {});
		return { createObjectURL, revokeObjectURL, click };
	}

	const XLSX =
		"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

	it.each([
		[
			"Exportar planos de aula em CSV",
			LESSON_PLAN_EXPORT_ROUTE,
			"csv",
			"text/csv",
			"Exportar CSV",
		],
		[
			"Exportar uso por professor em CSV",
			TEACHER_EXPORT_ROUTE,
			"csv",
			"text/csv",
			"Exportar CSV",
		],
		[
			"Exportar planos de aula em Excel",
			LESSON_PLAN_EXPORT_ROUTE,
			"xlsx",
			XLSX,
			"Exportar Excel",
		],
		[
			"Exportar uso por professor em Excel",
			TEACHER_EXPORT_ROUTE,
			"xlsx",
			XLSX,
			"Exportar Excel",
		],
	])(
		"%s baixa o arquivo com os filtros da tela",
		async (buttonName, route, fileType, accept, idleText) => {
			const filename = `relatorio-2026-10-25.${fileType}`;
			const pending = deferredResponse();
			const download = spyOnDownload();
			const { fetchMock } = openReports(
				reportsBackend({ [route]: () => pending.promise }),
				`${MARCH}&institution=${SCHOOL_A.id}`,
			);
			const user = userEvent.setup();
			await statCard("Planos gerados");

			await user.click(screen.getByRole("button", { name: buttonName }));

			const button = screen.getByRole("button", { name: buttonName });
			await waitFor(() => expect(button).toHaveTextContent("Exportando…"));
			expect(button).toBeDisabled();
			// Um arquivo por vez: o outro formato espera, sem dizer "Exportando…".
			const region = button.parentElement as HTMLElement;
			for (const other of within(region).getAllByRole("button")) {
				expect(other).toBeDisabled();
			}
			expect(within(region).getAllByText("Exportando…")).toHaveLength(1);

			pending.resolve(
				new Response("Professor;E-mail\n", {
					status: 200,
					headers: {
						"Content-Type": accept,
						"Content-Disposition": `attachment; filename="${filename}"`,
					},
				}),
			);

			await waitFor(() => expect(download.click).toHaveBeenCalledTimes(1));
			const link = download.click.mock.contexts[0] as HTMLAnchorElement;
			expect(link.download).toBe(filename);
			expect(link.href).toBe("blob:relatorio");
			expect(download.revokeObjectURL).toHaveBeenCalledWith("blob:relatorio");
			const [request] = requestsTo(fetchMock, route);
			expect(request.headers.get("Accept")).toBe(`${accept}, application/json`);
			expect(request.url.searchParams.get("file_type")).toBe(fileType);
			expect(filtersOf(request)).toEqual({
				start_date: "2026-03-01",
				end_date: "2026-03-31",
				institution: SCHOOL_A.id,
			});
			await waitFor(() => expect(button).toHaveTextContent(idleText));
		},
	);

	it("sem o nome do backend, usa um nome padrão com a extensão do formato", async () => {
		const download = spyOnDownload();
		openReports(
			reportsBackend({
				[TEACHER_EXPORT_ROUTE]: () =>
					new Response("x", {
						status: 200,
						headers: { "Content-Type": "text/csv" },
					}),
			}),
		);
		const user = userEvent.setup();
		await statCard("Planos gerados");

		await user.click(
			screen.getByRole("button", { name: "Exportar uso por professor em CSV" }),
		);

		await waitFor(() => expect(download.click).toHaveBeenCalledTimes(1));
		expect(
			(download.click.mock.contexts[0] as HTMLAnchorElement).download,
		).toBe("relatorio-professores.csv");

		await user.click(
			screen.getByRole("button", {
				name: "Exportar uso por professor em Excel",
			}),
		);

		await waitFor(() => expect(download.click).toHaveBeenCalledTimes(2));
		expect(
			(download.click.mock.contexts[1] as HTMLAnchorElement).download,
		).toBe("relatorio-professores.xlsx");
	});

	it("em erro, avisa abaixo do botão", async () => {
		openReports(
			reportsBackend({
				[LESSON_PLAN_EXPORT_ROUTE]: () =>
					errorResponse(500, "INTERNAL_ERROR", "Erro interno do servidor."),
			}),
		);
		const user = userEvent.setup();
		await statCard("Planos gerados");

		await user.click(
			screen.getByRole("button", { name: "Exportar planos de aula em CSV" }),
		);

		const region = screen.getByRole("region", { name: "Planos de aula" });
		expect(await within(region).findByRole("alert")).toHaveTextContent(
			"Erro interno do servidor.",
		);
	});
});
