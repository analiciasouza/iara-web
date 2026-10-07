const LOCALE = "pt-BR";

const integerFormatter = new Intl.NumberFormat(LOCALE, {
	maximumFractionDigits: 0,
});

const percentFormatter = new Intl.NumberFormat(LOCALE, {
	style: "percent",
	maximumFractionDigits: 1,
});

/** Contagem com separador de milhar pt-BR: `1234` → `"1.234"`. */
export function formatInteger(value: number): string {
	return integerFormatter.format(value);
}

/**
 * Percentual pt-BR a partir de um valor já na escala 0–100, que é como a API
 * envia (`87.5` → `"87,5%"`).
 */
export function formatPercentage(value: number): string {
	return percentFormatter.format(value / 100);
}
