import { z } from "zod";
import type { WellbeingModule } from "#/api/wellbeing";

const INTEGER_MESSAGE = "Informe um número inteiro.";
const LINK_FIELDS = ["link_url", "link_title"];

// A regra entre os dois campos só roda quando cada um, sozinho, é válido:
// assim aparece junto dos erros dos outros campos, sem sobrepor o erro de https.
const whenLinkFieldsAreValid = ({
	issues,
}: {
	issues: readonly { path?: readonly PropertyKey[] }[];
}) => !issues.some((issue) => LINK_FIELDS.includes(String(issue.path?.[0])));

// Só o óbvio é validado no cliente, espelhando os limites do backend; a
// validação que vale é a dele.
export const moduleSchema = z
	.object({
		title: z
			.string()
			.trim()
			.min(1, { error: "Informe o título." })
			.max(200, { error: "O título deve ter no máximo 200 caracteres." }),
		summary: z.string().max(500, {
			error: "O resumo deve ter no máximo 500 caracteres.",
		}),
		body: z.string(),
		link_title: z.string().trim().max(200, {
			error: "O título do link deve ter no máximo 200 caracteres.",
		}),
		// O host público só o backend confere (`validate_external_link`).
		link_url: z
			.string()
			.trim()
			.max(500, { error: "O link deve ter no máximo 500 caracteres." })
			.refine((url) => url === "" || /^https:\/\//i.test(url), {
				error: "O link deve começar com https://.",
			}),
		category: z.string().min(1, { error: "Selecione uma categoria." }),
		is_published: z.boolean(),
		position: z
			.number({ error: INTEGER_MESSAGE })
			.int({ error: INTEGER_MESSAGE })
			.min(0, { error: "A posição não pode ser negativa." }),
	})
	.refine((values) => values.link_url === "" || values.link_title !== "", {
		path: ["link_title"],
		error: "Informe o título do link.",
		when: whenLinkFieldsAreValid,
	})
	.refine((values) => values.link_url !== "" || values.link_title === "", {
		path: ["link_title"],
		error: "O título só pode ser preenchido junto com o link.",
		when: whenLinkFieldsAreValid,
	});

export type ModuleValues = z.infer<typeof moduleSchema>;

export const MODULE_FIELDS = [
	"title",
	"summary",
	"body",
	"link_title",
	"link_url",
	"category",
	"is_published",
	"position",
] as const;

/** Valores iniciais: os do conteúdo em edição ou os padrões do backend. */
export function moduleDefaults(module?: WellbeingModule): ModuleValues {
	return {
		title: module?.title ?? "",
		summary: module?.summary ?? "",
		body: module?.body ?? "",
		link_title: module?.link_title ?? "",
		link_url: module?.link_url ?? "",
		category: module?.category ?? "",
		is_published: module?.is_published ?? false,
		position: module?.position ?? 0,
	};
}
