import { z } from "zod";
import type {
	AIProvider,
	AIProviderCreateInput,
	AIProviderUpdateInput,
} from "#/api/ai-providers";
import { PROVIDER_TYPES } from "./provider-labels";

// Aceita vírgula, como se escreve em pt-BR; vazio é "usar a tabela de preços".
const priceField = z
	.string()
	.trim()
	.regex(/^(\d+([.,]\d+)?)?$/, { error: "Informe um valor como 0,15." });

// Só o óbvio é validado no cliente; a validação que vale é a do backend.
const baseSchema = z.object({
	provider_type: z.enum(PROVIDER_TYPES, {
		error: "Selecione o tipo de provedor.",
	}),
	name: z.string().trim().min(1, { error: "Informe o nome." }),
	base_url: z.string().trim().min(1, { error: "Informe a URL da API." }),
	api_key: z.string().trim(),
	model: z.string().trim().min(1, { error: "Informe o modelo." }),
	json_mode: z.boolean(),
	timeout_seconds: z
		.string()
		.trim()
		.regex(/^\d+$/, { error: "Informe o tempo em segundos, só com números." }),
	price_input_per_million: priceField,
	price_output_per_million: priceField,
});

// No cadastro a chave é obrigatória; na edição, em branco mantém a salva.
const createSchema = baseSchema.extend({
	api_key: z.string().trim().min(1, { error: "Informe a chave da API." }),
});

export type ProviderFormMode = "create" | "edit";
export type ProviderFormValues = z.infer<typeof baseSchema>;

export function providerFormSchema(mode: ProviderFormMode) {
	return mode === "create" ? createSchema : baseSchema;
}

export const PROVIDER_FORM_FIELDS = [
	"provider_type",
	"name",
	"base_url",
	"api_key",
	"model",
	"json_mode",
	"timeout_seconds",
	"price_input_per_million",
	"price_output_per_million",
] as const satisfies readonly (keyof ProviderFormValues)[];

/** Campos dentro de "Avançado": erro num deles abre a seção. */
export const ADVANCED_FIELDS: readonly string[] = [
	"json_mode",
	"timeout_seconds",
	"price_input_per_million",
	"price_output_per_million",
];

export const EMPTY_PROVIDER_FORM: Partial<ProviderFormValues> = {
	name: "",
	base_url: "",
	api_key: "",
	model: "",
	json_mode: true,
	timeout_seconds: "60",
	price_input_per_million: "",
	price_output_per_million: "",
};

/** Valores do formulário de edição; a chave começa em branco ("manter a atual"). */
export function toProviderFormValues(provider: AIProvider): ProviderFormValues {
	return {
		provider_type: provider.provider_type,
		name: provider.name,
		base_url: provider.base_url,
		api_key: "",
		model: provider.model,
		json_mode: provider.json_mode,
		timeout_seconds: String(provider.timeout_seconds),
		price_input_per_million: provider.price_input_per_million ?? "",
		price_output_per_million: provider.price_output_per_million ?? "",
	};
}

function toDecimal(value: string): string | null {
	return value === "" ? null : value.replace(",", ".");
}

export function toCreateInput(
	values: ProviderFormValues,
): AIProviderCreateInput {
	return {
		...values,
		timeout_seconds: Number(values.timeout_seconds),
		price_input_per_million: toDecimal(values.price_input_per_million),
		price_output_per_million: toDecimal(values.price_output_per_million),
	};
}

/** Corpo do `PATCH`: sem `api_key` quando ela ficou em branco. */
export function toUpdateInput(
	values: ProviderFormValues,
): AIProviderUpdateInput {
	const { api_key, ...changes } = toCreateInput(values);
	return api_key === "" ? changes : { ...changes, api_key };
}
