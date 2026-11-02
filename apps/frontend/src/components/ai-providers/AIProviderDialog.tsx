import { zodResolver } from "@hookform/resolvers/zod";
import { ChevronDown, Eye, EyeOff } from "lucide-react";
import { useId, useRef, useState } from "react";
import { type FieldErrors, type Resolver, useForm } from "react-hook-form";
import {
	type AIProvider,
	useCreateAIProvider,
	useTestAIProvider,
	useUpdateAIProvider,
} from "#/api/ai-providers";
import { ApiError, getErrorMessage } from "#/api/errors";
import FormActions from "#/components/FormActions";
import StatusNotice from "#/components/StatusNotice";
import { Button } from "#/components/ui/button";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "#/components/ui/collapsible";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
	FormRootMessage,
} from "#/components/ui/form";
import { Input } from "#/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { Switch } from "#/components/ui/switch";
import { applyApiErrorToForm } from "#/lib/form-errors";
import ApiKeyMask from "./ApiKeyMask";
import ConnectionTestResult from "./ConnectionTestResult";
import ModelField from "./ModelField";
import {
	ADVANCED_FIELDS,
	EMPTY_PROVIDER_FORM,
	PROVIDER_FORM_FIELDS,
	type ProviderFormMode,
	type ProviderFormValues,
	providerFormSchema,
	toCreateInput,
	toProviderFormValues,
	toUpdateInput,
} from "./provider-form";
import {
	baseUrlAfterTypeChange,
	PROVIDER_TYPE_LABELS,
	PROVIDER_TYPES,
} from "./provider-labels";

type AIProviderDialogProps = {
	/** Provedor a editar; sem ele, o diálogo cadastra um novo. */
	provider?: AIProvider;
	onClose: () => void;
	/** Confirmação para a tela, com o diálogo ainda aberto (cadastro). */
	onNotice: (message: string) => void;
	/** Confirmação para a tela, fechando o diálogo (edição salva). */
	onSuccess: (message: string) => void;
};

/**
 * Cadastro e edição de modelo de IA; montar só enquanto aberto. Depois de
 * cadastrar, segue aberto em modo edição: testar a conexão e listar os modelos
 * exigem o provedor salvo.
 */
export default function AIProviderDialog({
	provider,
	onClose,
	onNotice,
	onSuccess,
}: AIProviderDialogProps) {
	const [savedProvider, setSavedProvider] = useState(provider);
	const mode: ProviderFormMode = savedProvider ? "edit" : "create";
	// O resolver lê o modo atual: a chave deixa de ser obrigatória após o cadastro.
	const modeRef = useRef(mode);
	modeRef.current = mode;
	const resolver: Resolver<ProviderFormValues> = (values, context, options) =>
		zodResolver(providerFormSchema(modeRef.current))(values, context, options);

	const form = useForm<ProviderFormValues>({
		resolver,
		defaultValues: provider
			? toProviderFormValues(provider)
			: EMPTY_PROVIDER_FORM,
	});
	const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
	const [isKeyVisible, setIsKeyVisible] = useState(false);
	const [dialogNotice, setDialogNotice] = useState<string | null>(null);
	const createProvider = useCreateAIProvider();
	const updateProvider = useUpdateAIProvider();
	const testConnection = useTestAIProvider();
	const urlHintId = useId();
	const keyHintId = useId();

	const isSaving = createProvider.isPending || updateProvider.isPending;
	const isDirty = form.formState.isDirty;

	const openAdvancedOnError = (fields: string[]) => {
		if (fields.some((field) => ADVANCED_FIELDS.includes(field))) {
			setIsAdvancedOpen(true);
		}
	};
	const onInvalid = (errors: FieldErrors<ProviderFormValues>) =>
		openAdvancedOnError(Object.keys(errors));
	const onApiError = (error: unknown) => {
		applyApiErrorToForm(error, form.setError, PROVIDER_FORM_FIELDS);
		if (error instanceof ApiError) {
			openAdvancedOnError(Object.keys(error.details));
		}
	};

	const showSaved = (saved: AIProvider) => {
		setSavedProvider(saved);
		form.reset(toProviderFormValues(saved));
	};

	const submit = (values: ProviderFormValues) => {
		setDialogNotice(null);
		if (!savedProvider) {
			createProvider.mutate(toCreateInput(values), {
				onSuccess: (created) => {
					showSaved(created);
					testConnection.reset();
					onNotice(`Modelo ${created.name} cadastrado.`);
					setDialogNotice(
						"Modelo cadastrado e ainda inativo. Teste a conexão antes de ativá-lo.",
					);
				},
				onError: onApiError,
			});
			return;
		}
		updateProvider.mutate(
			{ id: savedProvider.id, changes: toUpdateInput(values) },
			{
				onSuccess: (updated) => onSuccess(`Modelo ${updated.name} atualizado.`),
				onError: onApiError,
			},
		);
	};

	// O teste usa os dados salvos: com alteração pendente, salva antes de testar.
	const runTest = (id: string) => {
		setDialogNotice(null);
		testConnection.mutate(id);
	};
	const saveAndTest = (id: string) =>
		form.handleSubmit((values) => {
			testConnection.reset();
			updateProvider.mutate(
				{ id, changes: toUpdateInput(values) },
				{
					onSuccess: (updated) => {
						showSaved(updated);
						runTest(updated.id);
					},
					onError: onApiError,
				},
			);
		}, onInvalid)();

	let testLabel = isDirty ? "Salvar e testar" : "Testar conexão";
	if (updateProvider.isPending && isDirty) {
		testLabel = "Salvando…";
	} else if (testConnection.isPending) {
		testLabel = "Testando…";
	}

	return (
		<Dialog
			open
			onOpenChange={(open) => {
				// Com o envio em andamento, fechar esconderia o resultado dele.
				if (!open && !isSaving) {
					onClose();
				}
			}}
		>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>
						{mode === "create"
							? "Adicionar modelo de IA"
							: "Editar modelo de IA"}
					</DialogTitle>
					<DialogDescription>
						{mode === "create"
							? "Cadastre um provedor compatível com a API da OpenAI. Ele começa inativo."
							: "As alterações valem na próxima geração, se este for o modelo em uso."}
					</DialogDescription>
				</DialogHeader>
				<Form {...form}>
					<form
						noValidate
						className="grid gap-4"
						onSubmit={form.handleSubmit(submit, onInvalid)}
					>
						<StatusNotice message={dialogNotice} />
						<FormRootMessage />
						<FormField
							control={form.control}
							name="provider_type"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Tipo de provedor</FormLabel>
									<Select
										value={field.value ?? ""}
										onValueChange={(value) => {
											const nextType =
												value as ProviderFormValues["provider_type"];
											form.setValue(
												"base_url",
												baseUrlAfterTypeChange(
													form.getValues("base_url"),
													field.value,
													nextType,
												),
												{ shouldDirty: true },
											);
											field.onChange(nextType);
										}}
									>
										<FormControl>
											<SelectTrigger onBlur={field.onBlur}>
												<SelectValue placeholder="Selecione o provedor" />
											</SelectTrigger>
										</FormControl>
										<SelectContent>
											{PROVIDER_TYPES.map((type) => (
												<SelectItem key={type} value={type}>
													{PROVIDER_TYPE_LABELS[type]}
												</SelectItem>
											))}
										</SelectContent>
									</Select>
									<FormMessage />
								</FormItem>
							)}
						/>
						<FormField
							control={form.control}
							name="name"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Nome</FormLabel>
									<FormControl>
										<Input autoComplete="off" {...field} />
									</FormControl>
									<FormMessage />
								</FormItem>
							)}
						/>
						<FormField
							control={form.control}
							name="base_url"
							render={({ field }) => (
								<FormItem>
									<FormLabel>URL da API</FormLabel>
									<FormControl aria-describedby={urlHintId}>
										<Input type="url" autoComplete="off" {...field} />
									</FormControl>
									<p id={urlHintId} className="text-sm text-foreground">
										Endereço compatível com a API da OpenAI. O do Ollama é o do
										servidor da plataforma.
									</p>
									<FormMessage />
								</FormItem>
							)}
						/>
						<FormField
							control={form.control}
							name="api_key"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Chave da API</FormLabel>
									<div className="relative">
										<FormControl
											aria-describedby={savedProvider ? keyHintId : undefined}
										>
											<Input
												type={isKeyVisible ? "text" : "password"}
												autoComplete="off"
												className="pr-11"
												{...field}
											/>
										</FormControl>
										<Button
											variant="ghost"
											size="icon"
											aria-label="Mostrar chave"
											aria-pressed={isKeyVisible}
											// Centrado no campo de 40px, menor que ele.
											className="absolute top-1/2 right-0.5 size-9 -translate-y-1/2"
											onClick={() => setIsKeyVisible((visible) => !visible)}
										>
											{isKeyVisible ? (
												<EyeOff aria-hidden="true" />
											) : (
												<Eye aria-hidden="true" />
											)}
										</Button>
									</div>
									{savedProvider && (
										<p id={keyHintId} className="text-sm text-foreground">
											{savedProvider.api_key_last4 === null ? (
												"A chave salva está ilegível. Informe a chave de novo."
											) : (
												<>
													Deixe em branco para manter a chave atual (
													<ApiKeyMask last4={savedProvider.api_key_last4} />
													).
												</>
											)}
										</p>
									)}
									<FormMessage />
								</FormItem>
							)}
						/>
						<FormField
							control={form.control}
							name="model"
							render={({ field, fieldState }) => (
								<ModelField
									providerId={savedProvider?.id}
									field={field}
									fieldState={fieldState}
								/>
							)}
						/>

						{savedProvider && (
							<div className="grid gap-3">
								<div>
									<Button
										variant="outline"
										disabled={isSaving || testConnection.isPending}
										onClick={() =>
											isDirty
												? void saveAndTest(savedProvider.id)
												: runTest(savedProvider.id)
										}
									>
										{testLabel}
									</Button>
								</div>
								<ConnectionTestResult
									result={testConnection.data}
									errorMessage={
										testConnection.isError
											? getErrorMessage(testConnection.error)
											: undefined
									}
								/>
							</div>
						)}

						<Collapsible open={isAdvancedOpen} onOpenChange={setIsAdvancedOpen}>
							<CollapsibleTrigger asChild>
								<Button variant="ghost" className="-ml-4 px-4">
									<ChevronDown
										aria-hidden="true"
										className={
											isAdvancedOpen
												? "rotate-180 motion-safe:transition-transform"
												: "motion-safe:transition-transform"
										}
									/>
									Avançado
								</Button>
							</CollapsibleTrigger>
							<CollapsibleContent className="grid gap-4 pt-2">
								<FormField
									control={form.control}
									name="json_mode"
									render={({ field }) => (
										<FormItem className="flex items-center justify-between gap-4">
											<FormLabel>Resposta em JSON</FormLabel>
											<FormControl>
												<Switch
													checked={field.value}
													onCheckedChange={field.onChange}
													onBlur={field.onBlur}
												/>
											</FormControl>
											<FormMessage />
										</FormItem>
									)}
								/>
								<FormField
									control={form.control}
									name="timeout_seconds"
									render={({ field }) => (
										<FormItem>
											<FormLabel>Tempo limite (segundos)</FormLabel>
											<FormControl>
												<Input
													inputMode="numeric"
													autoComplete="off"
													{...field}
												/>
											</FormControl>
											<FormMessage />
										</FormItem>
									)}
								/>
								<PriceField
									name="price_input_per_million"
									label="Preço de entrada (US$ por 1 milhão de tokens)"
									control={form.control}
								/>
								<PriceField
									name="price_output_per_million"
									label="Preço de saída (US$ por 1 milhão de tokens)"
									control={form.control}
								/>
								<p className="text-sm text-foreground">
									Preços em branco usam a tabela de preços do sistema.
								</p>
							</CollapsibleContent>
						</Collapsible>

						<FormActions
							submitLabel={
								mode === "create" ? "Cadastrar" : "Salvar alterações"
							}
							pendingLabel={mode === "create" ? "Cadastrando…" : "Salvando…"}
							isPending={isSaving}
							onCancel={onClose}
						/>
					</form>
				</Form>
			</DialogContent>
		</Dialog>
	);
}

type PriceFieldProps = {
	name: "price_input_per_million" | "price_output_per_million";
	label: string;
	control: ReturnType<typeof useForm<ProviderFormValues>>["control"];
};

function PriceField({ name, label, control }: PriceFieldProps) {
	return (
		<FormField
			control={control}
			name={name}
			render={({ field }) => (
				<FormItem>
					<FormLabel>{label}</FormLabel>
					<FormControl>
						<Input inputMode="decimal" autoComplete="off" {...field} />
					</FormControl>
					<FormMessage />
				</FormItem>
			)}
		/>
	);
}
