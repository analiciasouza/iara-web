import type { ProviderType } from "#/api/ai-providers";

/** Valores de `provider_type`, na ordem do select (a mesma dos `choices` do backend). */
export const PROVIDER_TYPES = [
	"openai",
	"qwen",
	"gemini",
	"anthropic",
	"groq",
	"openrouter",
	"ollama",
	"custom",
] as const satisfies readonly ProviderType[];

/** Rótulos dos `choices` de `provider_type` no backend. */
export const PROVIDER_TYPE_LABELS: Record<ProviderType, string> = {
	openai: "OpenAI",
	qwen: "Qwen",
	gemini: "Gemini",
	anthropic: "Claude",
	groq: "Groq",
	openrouter: "OpenRouter",
	ollama: "Ollama (local)",
	custom: "Outro compatível",
};

// Endereço compatível com a API da OpenAI de cada provedor. O do Ollama é
// relativo ao servidor do Django, não ao navegador de quem cadastra.
export const DEFAULT_BASE_URLS: Record<ProviderType, string> = {
	openai: "https://api.openai.com/v1",
	qwen: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
	gemini: "https://generativelanguage.googleapis.com/v1beta/openai/",
	anthropic: "https://api.anthropic.com/v1/",
	groq: "https://api.groq.com/openai/v1",
	openrouter: "https://openrouter.ai/api/v1",
	ollama: "http://localhost:11434/v1",
	custom: "",
};

/**
 * URL depois de trocar o tipo: a padrão do novo tipo, só se a atual estiver
 * vazia ou ainda for a padrão do tipo anterior — URL digitada não se perde.
 */
export function baseUrlAfterTypeChange(
	currentUrl: string,
	previousType: ProviderType | undefined,
	nextType: ProviderType,
): string {
	const isUntouched =
		currentUrl.trim() === "" ||
		(previousType !== undefined &&
			currentUrl === DEFAULT_BASE_URLS[previousType]);
	return isUntouched ? DEFAULT_BASE_URLS[nextType] : currentUrl;
}

export const MASK = "••••";

/** Final da chave para exibir: `"1234"` → `"••••1234"`; chave curta (`"****"`) → `"••••"`. */
export function maskedApiKey(last4: string): string {
	return last4 === "****" ? MASK : `${MASK}${last4}`;
}
