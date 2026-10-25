import { useId, useState } from "react";
import type {
	ControllerFieldState,
	ControllerRenderProps,
} from "react-hook-form";
import { useAIProviderModels } from "#/api/ai-providers";
import { getErrorMessage } from "#/api/errors";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import type { ProviderFormValues } from "./provider-form";

// Item do select que troca para o campo livre. Não colide com nome de modelo:
// os provedores não usam espaço nem reticências.
const OTHER_MODEL = "Outro modelo…";

type ModelFieldProps = {
	/** Provedor salvo; sem ele não há `/models/` e o campo é só livre. */
	providerId: string | undefined;
	field: ControllerRenderProps<ProviderFormValues, "model">;
	fieldState: ControllerFieldState;
};

/**
 * Modelo do provedor: select com a lista de `/models/` e campo livre de reserva,
 * para modelo que não está na lista, lista vazia ou falha ao listar.
 */
export default function ModelField({
	providerId,
	field,
	fieldState,
}: ModelFieldProps) {
	const models = useAIProviderModels(providerId);
	const [prefersCustom, setPrefersCustom] = useState(false);
	const selectId = useId();
	const inputId = useId();
	const hintId = useId();
	const errorId = useId();

	const available = models.data?.models ?? [];
	const isLoading = providerId !== undefined && models.isPending;
	const hasList = !isLoading && available.length > 0;
	const isCustom = prefersCustom || !available.includes(field.value);
	// Quem guarda o valor (o select ou o campo livre) recebe o erro do campo.
	const showsInput = !isLoading && (!hasList || isCustom);
	const error = fieldState.error?.message;

	let hint: string | undefined;
	if (models.isError) {
		hint = `${getErrorMessage(models.error)} Digite o nome do modelo.`;
	} else if (models.isSuccess && available.length === 0) {
		hint = "O provedor não informou modelos. Digite o nome do modelo.";
	}

	const describedBy = (ownsError: boolean) =>
		[hint && hintId, ownsError && error && errorId].filter(Boolean).join(" ") ||
		undefined;

	return (
		<div className="grid gap-2">
			{isLoading ? (
				<>
					<Label htmlFor={selectId}>Modelo</Label>
					<Select disabled value="">
						<SelectTrigger id={selectId}>
							<SelectValue placeholder="Carregando modelos…" />
						</SelectTrigger>
						<SelectContent />
					</Select>
				</>
			) : hasList ? (
				<>
					<Label htmlFor={selectId}>Modelo</Label>
					<Select
						value={isCustom ? OTHER_MODEL : field.value}
						onValueChange={(value) => {
							// O select nativo oculto do Radix emite "" ao trocar de opções; não é escolha.
							if (!value) {
								return;
							}
							if (value === OTHER_MODEL) {
								setPrefersCustom(true);
								return;
							}
							setPrefersCustom(false);
							field.onChange(value);
						}}
					>
						<SelectTrigger
							id={selectId}
							aria-invalid={!showsInput && !!error}
							aria-describedby={describedBy(!showsInput)}
							onBlur={field.onBlur}
						>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{available.map((model) => (
								<SelectItem key={model} value={model}>
									{model}
								</SelectItem>
							))}
							<SelectItem value={OTHER_MODEL}>{OTHER_MODEL}</SelectItem>
						</SelectContent>
					</Select>
				</>
			) : null}

			{showsInput && (
				<>
					<Label htmlFor={inputId}>
						{hasList ? "Nome do modelo" : "Modelo"}
					</Label>
					<Input
						id={inputId}
						autoComplete="off"
						aria-invalid={!!error}
						aria-describedby={describedBy(true)}
						{...field}
					/>
				</>
			)}

			{hint && (
				<p id={hintId} className="text-sm text-foreground">
					{hint}
				</p>
			)}
			{error && (
				<p id={errorId} className="text-sm text-destructive">
					{error}
				</p>
			)}
		</div>
	);
}
