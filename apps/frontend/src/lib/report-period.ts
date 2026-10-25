// Período padrão da tela de Relatórios: os últimos 30 dias, hoje incluído.
const DEFAULT_PERIOD_DAYS = 30;

/** `YYYY-MM-DD` no fuso do navegador — o mesmo dia que o administrador vê no calendário. */
export function toIsoDate(date: Date): string {
	const month = String(date.getMonth() + 1).padStart(2, "0");
	const day = String(date.getDate()).padStart(2, "0");
	return `${date.getFullYear()}-${month}-${day}`;
}

export function defaultReportPeriod(today = new Date()) {
	const start = new Date(today);
	start.setDate(today.getDate() - (DEFAULT_PERIOD_DAYS - 1));
	return { startDate: toIsoDate(start), endDate: toIsoDate(today) };
}
