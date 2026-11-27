const LOCALE = "pt-BR";

const integerFormatter = new Intl.NumberFormat(LOCALE, {
	maximumFractionDigits: 0,
});

const percentFormatter = new Intl.NumberFormat(LOCALE, {
	style: "percent",
	maximumFractionDigits: 1,
});

const decimalFormatter = new Intl.NumberFormat(LOCALE, {
	maximumFractionDigits: 1,
});

const dateFormatter = new Intl.DateTimeFormat(LOCALE, { dateStyle: "short" });

/** Data pt-BR a partir do ISO 8601 da API: `"2026-03-05T12:00:00Z"` → `"05/03/2026"`. */
export function formatDate(isoDate: string): string {
	return dateFormatter.format(new Date(isoDate));
}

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

/** Duração curta em pt-BR a partir de segundos: `8.3` → `"8,3 s"`, `75` → `"1 min 15 s"`. */
export function formatDuration(seconds: number): string {
	if (seconds < 60) {
		return `${decimalFormatter.format(seconds)} s`;
	}
	const minutes = Math.floor(seconds / 60);
	const rest = Math.round(seconds - minutes * 60);
	return rest ? `${minutes} min ${rest} s` : `${minutes} min`;
}

const BYTES_PER_KB = 1024;
const FILE_SIZE_UNITS = ["KB", "MB", "GB"];

/** Tamanho de arquivo em pt-BR, base 1024: `348160` → `"340 KB"`, `2516582` → `"2,4 MB"`. */
export function formatFileSize(bytes: number): string {
	if (bytes < BYTES_PER_KB) {
		return `${integerFormatter.format(bytes)} B`;
	}
	let size = bytes / BYTES_PER_KB;
	let unitIndex = 0;
	while (size >= BYTES_PER_KB && unitIndex < FILE_SIZE_UNITS.length - 1) {
		size /= BYTES_PER_KB;
		unitIndex += 1;
	}
	return `${decimalFormatter.format(size)} ${FILE_SIZE_UNITS[unitIndex]}`;
}
