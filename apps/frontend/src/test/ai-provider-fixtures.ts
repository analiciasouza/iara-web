import type { AIProvider } from "#/api/ai-providers";

export { AI_PROVIDERS_ROUTE } from "./http";
export const CREATE_AI_PROVIDER_ROUTE = "POST /api/v1/ai/providers/";

export function aiProviderRoute(method: "PATCH" | "DELETE", id: string) {
	return `${method} /api/v1/ai/providers/${id}/`;
}

export function activateRoute(id: string) {
	return `POST /api/v1/ai/providers/${id}/activate/`;
}

export function testRoute(id: string) {
	return `POST /api/v1/ai/providers/${id}/test/`;
}

export function modelsRoute(id: string) {
	return `GET /api/v1/ai/providers/${id}/models/`;
}

export const ACTIVE_PROVIDER: AIProvider = {
	id: "8a6e0f1c-0000-4000-8000-0000000000c1",
	name: "Qwen produção",
	provider_type: "qwen",
	base_url: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1",
	model: "qwen-plus",
	api_key_last4: "1234",
	json_mode: true,
	timeout_seconds: 60,
	price_input_per_million: null,
	price_output_per_million: null,
	is_active: true,
	created_at: "2026-03-05T12:00:00Z",
	updated_at: "2026-03-05T12:00:00Z",
};

export const GROQ_PROVIDER: AIProvider = {
	...ACTIVE_PROVIDER,
	id: "8a6e0f1c-0000-4000-8000-0000000000c2",
	name: "Groq rápido",
	provider_type: "groq",
	base_url: "https://api.groq.com/openai/v1",
	model: "llama-3.3-70b",
	api_key_last4: "9f2a",
	is_active: false,
};

export const SHORT_KEY_PROVIDER: AIProvider = {
	...GROQ_PROVIDER,
	id: "8a6e0f1c-0000-4000-8000-0000000000c3",
	name: "OpenAI teste",
	provider_type: "openai",
	base_url: "https://api.openai.com/v1",
	model: "gpt-4o-mini",
	api_key_last4: "****",
};

export const BROKEN_KEY_PROVIDER: AIProvider = {
	...GROQ_PROVIDER,
	id: "8a6e0f1c-0000-4000-8000-0000000000c4",
	name: "Ollama local",
	provider_type: "ollama",
	base_url: "http://localhost:11434/v1",
	model: "llama3",
	api_key_last4: null,
};

/** Envelope de paginação do DRF; `count` pode ser maior que a página devolvida. */
export function providerPage(results: AIProvider[], count = results.length) {
	return { count, next: null, previous: null, results };
}
