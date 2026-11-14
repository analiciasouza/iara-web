import { zodResolver } from "@hookform/resolvers/zod";
import { useCallback, useId, useState } from "react";
import { useForm } from "react-hook-form";
import { getErrorMessage } from "#/api/errors";
import {
	useWellbeingCategories,
	type WellbeingCategory,
	type WellbeingModule,
} from "#/api/wellbeing";
import ErrorState from "#/components/ErrorState";
import FormActions from "#/components/FormActions";
import StatusNotice from "#/components/StatusNotice";
import { Button } from "#/components/ui/button";
import { Form, FormRootMessage } from "#/components/ui/form";
import { Skeleton } from "#/components/ui/skeleton";
import { applyApiErrorToForm } from "#/lib/form-errors";
import MaterialSection, {
	initialMaterialType,
	type MaterialType,
} from "./MaterialSection";
import ModuleCoverSection from "./ModuleCoverSection";
import { AdvancedFields, ModuleFields } from "./ModuleFields";
import ModuleMediaSection from "./ModuleMediaSection";
import {
	MODULE_FIELDS,
	type ModuleValues,
	moduleDefaults,
	moduleSchema,
} from "./module-schema";
import { useModuleSave } from "./use-module-save";

type ModuleFormProps = {
	/** Conteúdo em edição; ausente no cadastro. */
	module?: WellbeingModule;
	/** Volta para a lista sem salvar. */
	onClose: () => void;
	/** Tudo salvo e enviado: recebe a confirmação em pt-BR para a lista exibir. */
	onSuccess: (message: string) => void;
};

/**
 * Cadastro e edição de conteúdo, no cartão da página, no lugar da lista. Capa e
 * anexos são escolhidos antes do "Salvar", que salva o conteúdo e depois envia
 * os arquivos. Montar só enquanto aberto.
 */
export default function ModuleForm({
	module,
	onClose,
	onSuccess,
}: ModuleFormProps) {
	const categories = useWellbeingCategories();
	const titleId = useId();
	const options = categories.data?.results;
	const hasCategories = options !== undefined && options.length > 0;

	return (
		<section aria-labelledby={titleId}>
			{hasCategories ? (
				<ModuleFormBody
					titleId={titleId}
					module={module}
					categories={options}
					onClose={onClose}
					onSuccess={onSuccess}
				/>
			) : (
				<>
					<FormTitle id={titleId} isEditing={module !== undefined} />
					<div className="grid justify-items-start gap-6">
						{categories.isPending && (
							<div className="grid w-full gap-2">
								<output className="sr-only">Carregando categorias…</output>
								<Skeleton className="h-5 w-32" />
								<Skeleton className="h-10 w-full" />
							</div>
						)}
						{categories.isError && (
							<ErrorState
								message={getErrorMessage(categories.error)}
								onRetry={() => void categories.refetch()}
							/>
						)}
						{options?.length === 0 && (
							<p className="text-base text-foreground">
								Nenhuma categoria de bem-estar cadastrada. O conteúdo precisa de
								uma categoria para ser salvo.
							</p>
						)}
						{/* Sem formulário não há rodapé: este é o caminho de volta. */}
						<Button variant="outline" onClick={onClose}>
							Voltar para a lista
						</Button>
					</div>
				</>
			)}
		</section>
	);
}

function FormTitle({ id, isEditing }: { id: string; isEditing: boolean }) {
	return (
		// min-h-9: o título fica na mesma altura do título da lista, que divide a linha com um botão.
		<div className="flex min-h-9 items-center pb-4">
			<h2 id={id} className="text-lg font-normal text-foreground">
				{isEditing ? "Editar conteúdo" : "Cadastro de conteúdo"}
			</h2>
		</div>
	);
}

type ModuleFormBodyProps = Omit<ModuleFormProps, "module"> & {
	titleId: string;
	module?: WellbeingModule;
	categories: WellbeingCategory[];
};

function ModuleFormBody({
	titleId,
	module,
	categories,
	onClose,
	onSuccess,
}: ModuleFormBodyProps) {
	const formId = useId();
	const moduleSave = useModuleSave({ module, onSuccess });
	const { moduleId, isSaving, progressLabel, discardCover } = moduleSave;
	const [notice, setNotice] = useState<string | null>(null);
	const [materialType, setMaterialType] = useState(() =>
		initialMaterialType(module),
	);
	// Conteúdo do tipo Imagem dispensa capa (decisão da usuária em 13/11/2026):
	// a seção some e a capa escolhida e ainda não enviada é descartada, para não
	// subir escondida no "Salvar". A capa já salva fica como está.
	const showCover = materialType !== "IMAGE";
	const changeMaterialType = useCallback(
		(type: MaterialType) => {
			setMaterialType(type);
			if (type === "IMAGE") {
				discardCover();
			}
		},
		[discardCover],
	);
	const form = useForm<ModuleValues>({
		resolver: zodResolver(moduleSchema),
		defaultValues: moduleDefaults(module),
	});

	const submit = (values: ModuleValues) => {
		setNotice(null);
		return moduleSave
			.save(values)
			.catch((error: unknown) =>
				applyApiErrorToForm(error, form.setError, MODULE_FIELDS),
			);
	};

	return (
		<>
			<FormTitle id={titleId} isEditing={moduleId !== null} />
			<StatusNotice message={notice} />
			{moduleSave.failureMessage && (
				<p
					role="alert"
					className="mb-6 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
				>
					{moduleSave.failureMessage}
				</p>
			)}
			<div className="grid gap-6">
				<Form {...form}>
					<form
						id={formId}
						noValidate
						className="grid gap-4"
						onSubmit={form.handleSubmit(submit)}
					>
						<FormRootMessage />
						<ModuleFields
							categories={categories}
							isEditing={moduleId !== null}
						/>
						<MaterialSection
							savedModule={moduleSave.savedModule}
							materialType={materialType}
							onMaterialTypeChange={changeMaterialType}
							onAddMedia={(files, kind) => {
								setNotice(null);
								moduleSave.addMedia(files, kind);
							}}
							isSaving={isSaving}
						/>
						<ModuleMediaSection
							moduleId={moduleId}
							pendingMedia={moduleSave.pendingMedia}
							onDiscard={moduleSave.discardMedia}
							isSaving={isSaving}
							onNotice={setNotice}
						/>
						{showCover && (
							<ModuleCoverSection
								moduleId={moduleId}
								pendingCover={moduleSave.pendingCover}
								onPick={moduleSave.pickCover}
								onDiscard={discardCover}
								isSaving={isSaving}
								onNotice={setNotice}
							/>
						)}
						<AdvancedFields />
					</form>
				</Form>
				<UploadProgress label={progressLabel} />
				<FormActions
					variant="page"
					formId={formId}
					submitLabel="Salvar"
					pendingLabel={progressLabel ? "Enviando…" : "Salvando…"}
					isPending={isSaving}
					onCancel={onClose}
				/>
			</div>
		</>
	);
}

/**
 * Arquivo que está subindo no "Salvar". O `fetch` não informa percentual,
 * então o progresso é indeterminado.
 */
function UploadProgress({ label }: { label: string | null }) {
	return (
		// Sem envio, a região fica só para o leitor de tela e não abre espaço no rodapé.
		<div className={label ? "grid justify-items-end gap-2" : "sr-only"}>
			{/* A região existe antes do envio: só assim o início dele é anunciado. */}
			<output className="text-sm text-foreground">{label ?? ""}</output>
			{label && (
				<progress
					aria-label={label}
					className="h-2 w-full max-w-xs accent-primary"
				/>
			)}
		</div>
	);
}
