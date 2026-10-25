import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { setTokens } from "#/auth/storage";
import {
	deferredResponse,
	errorResponse,
	jsonResponse,
	mockFetch,
	REPORT_SUMMARY,
	REPORT_SUMMARY_ROUTE,
	requestsTo,
	sessionResponse,
} from "#/test/http";
import { renderApp } from "#/test/render-app";

vi.mock("@tanstack/react-devtools", () => ({ TanStackDevtools: () => null }));

function openDashboard(summaryResponse: () => Response | Promise<Response>) {
	setTokens({ access: "a-1", refresh: "r-1" });
	const fetchMock = mockFetch(({ route }) =>
		route === REPORT_SUMMARY_ROUTE ? summaryResponse() : sessionResponse(route),
	);
	renderApp("/");
	return fetchMock;
}

function statCard(name: string) {
	return screen.findByRole("article", { name });
}

function statsRegion() {
	return screen.findByRole("region", { name: "Indicadores" });
}

describe("rota / (Dashboard)", () => {
	it("mostra o cabeçalho da página sem botão de ação", async () => {
		openDashboard(() => jsonResponse(200, REPORT_SUMMARY));

		const main = await screen.findByRole("main");
		expect(
			within(main).getByRole("heading", { level: 1, name: "Dashboard" }),
		).toBeInTheDocument();
		expect(
			within(main).getByText(
				"Acompanhe os principais indicadores de uso da plataforma.",
			),
		).toBeInTheDocument();
		await statCard("Professores ativos");
		// A única ação da página é a do bloco "Modelo de IA", não do cabeçalho.
		expect(within(main).getAllByRole("button")).toHaveLength(1);
		expect(
			within(main).getByRole("button", { name: "Adicionar modelo" }),
		).toBeInTheDocument();
	});

	it("mostra os três números formatados em pt-BR", async () => {
		openDashboard(() => jsonResponse(200, REPORT_SUMMARY));

		expect(
			within(await statCard("Professores ativos")).getByText("1.234"),
		).toBeInTheDocument();
		expect(
			within(await statCard("Planos de aula gerados")).getByText("5.678"),
		).toBeInTheDocument();
		// success_rate já chega em percentual (0–100), não em fração.
		expect(
			within(await statCard("Taxa de sucesso")).getByText("87,5%"),
		).toBeInTheDocument();
		const stats = await statsRegion();
		expect(within(stats).getAllByRole("article")).toHaveLength(3);
		expect(within(stats).queryByRole("status")).not.toBeInTheDocument();
	});

	it("mostra zeros quando ainda não há professor nem plano", async () => {
		openDashboard(() =>
			jsonResponse(200, {
				active_teachers: 0,
				lesson_plans_generated: 0,
				success_rate: 0,
			}),
		);

		expect(
			within(await statCard("Taxa de sucesso")).getByText("0%"),
		).toBeInTheDocument();
		expect(
			within(await statCard("Professores ativos")).getByText("0"),
		).toBeInTheDocument();
	});

	it("enquanto carrega, mostra skeleton com a forma dos três cartões", async () => {
		const pendingSummary = deferredResponse();
		openDashboard(() => pendingSummary.promise);

		const stats = await statsRegion();
		expect(await within(stats).findByRole("status")).toHaveTextContent(
			"Carregando indicadores…",
		);
		// Quatro blocos por cartão: título, ícone, valor e descrição.
		expect(stats.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(12);
		expect(within(stats).queryByRole("article")).not.toBeInTheDocument();

		pendingSummary.resolve(jsonResponse(200, REPORT_SUMMARY));

		await statCard("Professores ativos");
		expect(within(stats).queryByRole("status")).not.toBeInTheDocument();
		expect(stats.querySelector('[data-slot="skeleton"]')).toBeNull();
	});

	it("em erro, mostra a mensagem do backend e busca de novo ao tentar novamente", async () => {
		let attempts = 0;
		const fetchMock = openDashboard(() => {
			attempts += 1;
			return attempts === 1
				? errorResponse(403, "FORBIDDEN", "Você não tem permissão.")
				: jsonResponse(200, REPORT_SUMMARY);
		});
		const user = userEvent.setup();

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Você não tem permissão.",
		);
		expect(
			within(await statsRegion()).queryByRole("article"),
		).not.toBeInTheDocument();
		// O cabeçalho da página continua visível: o erro é só do bloco de dados.
		expect(
			screen.getByRole("heading", { level: 1, name: "Dashboard" }),
		).toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Tentar novamente" }));

		await statCard("Professores ativos");
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
		expect(requestsTo(fetchMock, REPORT_SUMMARY_ROUTE)).toHaveLength(2);
	});

	it("volta ao skeleton enquanto a nova tentativa está em andamento", async () => {
		let attempts = 0;
		const pendingRetry = deferredResponse();
		openDashboard(() => {
			attempts += 1;
			return attempts === 1
				? errorResponse(404, "NOT_FOUND", "Recurso não encontrado.")
				: pendingRetry.promise;
		});
		const user = userEvent.setup();

		await user.click(
			await screen.findByRole("button", { name: "Tentar novamente" }),
		);

		expect(
			await within(await statsRegion()).findByRole("status"),
		).toHaveTextContent("Carregando indicadores…");
		// Sem botão durante a tentativa: não há como disparar a busca em dobro.
		expect(
			screen.queryByRole("button", { name: "Tentar novamente" }),
		).not.toBeInTheDocument();
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();

		pendingRetry.resolve(jsonResponse(200, REPORT_SUMMARY));
		await statCard("Taxa de sucesso");
	});

	it("não expõe detalhe técnico quando a resposta não segue o contrato", async () => {
		openDashboard(() => new Response("<html>404</html>", { status: 404 }));

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Recurso não encontrado.",
		);
	});
});
