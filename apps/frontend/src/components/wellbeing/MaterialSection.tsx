import { useEffect, useId, useState } from "react";
import { useFormContext } from "react-hook-form";
import type { WellbeingMediaKind, WellbeingModule } from "#/api/wellbeing";
import FileUpload from "#/components/FileUpload";
import {
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "#/components/ui/form";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { formatFileSize } from "#/lib/format";
import {
	checkMediaFileOfKind,
	MEDIA_KIND_OPTIONS,
	MEDIA_MAX_BYTES,
} from "./media-file";
import type { ModuleValues } from "./module-schema";

export type MaterialType = "LINK" | WellbeingMediaKind;

const FILE_KINDS: WellbeingMediaKind[] = ["PDF", "IMAGE", "VIDEO"];

type MaterialSectionProps = {
	/** Última versão salva do conteúdo: dela vem o link exibido como "Link salvo". */
	savedModule?: WellbeingModule;
	/** Tipo escolhido; fica no formulário porque também decide se a capa aparece. */
	materialType: MaterialType | undefined;
	onMaterialTypeChange: (type: MaterialType) => void;
	/** Recebe os arquivos aceitos, que entram na lista de anexos a enviar. */
	onAddMedia: (files: File[], kind: WellbeingMediaKind) => void;
	/** "Salvar" em andamento: a escolha de arquivo trava até terminar. */
	isSaving: boolean;
};

/** Com link salvo, o tipo já abre nele: é o que o conteúdo tem. */
export function initialMaterialType(
	module?: WellbeingModule,
): MaterialType | undefined {
	return module?.link_url ? "LINK" : undefined;
}

/**
 * "Tipo de material": Link mostra os campos do link (único por conteúdo, pelo
 * model); PDF, Imagem e Vídeo mostram a área de envio daquele tipo. Os
 * arquivos escolhidos só sobem no "Salvar".
 */
export default function MaterialSection({
	savedModule,
	materialType,
	onMaterialTypeChange,
	onAddMedia,
	isSaving,
}: MaterialSectionProps) {
	const typeId = useId();
	const { formState } = useFormContext<ModuleValues>();
	const hasLinkError =
		formState.errors.link_url !== undefined ||
		formState.errors.link_title !== undefined;
	const hasSavedLink = Boolean(savedModule?.link_url);
	// Erro num campo do link mostra os campos, senão a mensagem ficaria escondida.
	useEffect(() => {
		if (hasLinkError) {
			onMaterialTypeChange("LINK");
		}
	}, [hasLinkError, onMaterialTypeChange]);

	return (
		<section aria-label="Material" className="grid gap-4">
			<div className="grid w-full max-w-85.75 gap-2">
				<Label htmlFor={typeId} variant="field">
					Tipo de material
				</Label>
				<Select
					value={materialType}
					onValueChange={(value) => onMaterialTypeChange(value as MaterialType)}
					disabled={isSaving}
				>
					<SelectTrigger id={typeId}>
						<SelectValue placeholder="Selecione o tipo" />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value="LINK">
							{hasSavedLink ? "Trocar link" : "Link"}
						</SelectItem>
						{FILE_KINDS.map((kind) => (
							<SelectItem key={kind} value={kind}>
								{MEDIA_KIND_OPTIONS[kind].label}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>

			{materialType === "LINK" && <LinkFields savedModule={savedModule} />}
			{materialType && materialType !== "LINK" && (
				// `key`: trocar o tipo limpa as recusas do tipo anterior.
				<MediaPicker
					key={materialType}
					kind={materialType}
					onAddMedia={onAddMedia}
					isSaving={isSaving}
				/>
			)}
		</section>
	);
}

function LinkFields({ savedModule }: { savedModule?: WellbeingModule }) {
	const { control } = useFormContext<ModuleValues>();
	const linkHintId = useId();

	return (
		<>
			<div className="grid items-start gap-4 md:grid-cols-2">
				<FormField
					control={control}
					name="link_title"
					render={({ field }) => (
						<FormItem>
							<FormLabel variant="field">Título do link</FormLabel>
							<FormControl>
								<Input autoComplete="off" {...field} />
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={control}
					name="link_url"
					render={({ field }) => (
						<FormItem>
							<FormLabel variant="field">Link (URL)</FormLabel>
							<FormControl aria-describedby={linkHintId}>
								<Input
									type="url"
									inputMode="url"
									autoComplete="off"
									{...field}
								/>
							</FormControl>
							<p id={linkHintId} className="text-xs text-foreground">
								Ex.: vídeo do YouTube. Use https://
							</p>
							<FormMessage />
						</FormItem>
					)}
				/>
			</div>
			{savedModule?.link_url && (
				<SavedLink url={savedModule.link_url} title={savedModule.link_title} />
			)}
		</>
	);
}

type MediaPickerProps = {
	kind: WellbeingMediaKind;
	onAddMedia: (files: File[], kind: WellbeingMediaKind) => void;
	isSaving: boolean;
};

/** Área de envio de um tipo: confere tipo e tamanho e manda os aceitos para a lista. */
function MediaPicker({ kind, onAddMedia, isSaving }: MediaPickerProps) {
	const inputId = useId();
	const errorId = useId();
	const [errors, setErrors] = useState<string[]>([]);
	const option = MEDIA_KIND_OPTIONS[kind];
	const hint =
		`Arraste ou clique para escolher um ou mais ${option.plural}, ` +
		`até ${formatFileSize(MEDIA_MAX_BYTES[kind])} cada. Eles são enviados ao salvar.`;

	const pick = (files: File[]) => {
		// Com um arquivo só, a mensagem dispensa o nome: ele é o que acabou de ser escolhido.
		const describeFailure = (file: File, message: string) =>
			files.length > 1 ? `${file.name}: ${message}` : message;
		const accepted: File[] = [];
		const failures: string[] = [];
		for (const file of files) {
			const check = checkMediaFileOfKind(file, kind);
			if (check.ok) {
				accepted.push(file);
			} else {
				failures.push(describeFailure(file, check.error));
			}
		}
		setErrors(failures);
		if (accepted.length > 0) {
			onAddMedia(accepted, kind);
		}
	};

	return (
		<div className="grid gap-2">
			<Label htmlFor={inputId} variant="field">
				Adicionar {option.noun}
			</Label>
			<FileUpload
				id={inputId}
				accept={option.accept}
				multiple
				hint={hint}
				onFilesChange={pick}
				disabled={isSaving}
				aria-invalid={errors.length > 0}
				aria-describedby={errors.length > 0 ? errorId : undefined}
			/>
			<PickErrors id={errorId} errors={errors} />
		</div>
	);
}

function PickErrors({ id, errors }: { id: string; errors: string[] }) {
	if (errors.length === 0) {
		return null;
	}
	if (errors.length === 1) {
		return (
			<p id={id} role="alert" className="text-sm text-destructive">
				{errors[0]}
			</p>
		);
	}
	return (
		<div id={id} role="alert" className="text-sm text-destructive">
			<p>Alguns arquivos não foram adicionados:</p>
			<ul className="list-disc pl-5">
				{errors.map((message) => (
					<li key={message}>{message}</li>
				))}
			</ul>
		</div>
	);
}

/** Link já salvo no conteúdo, para conferir o destino antes de trocá-lo. */
function SavedLink({ url, title }: { url: string; title: string }) {
	return (
		<p className="text-sm text-foreground">
			Link salvo:{" "}
			{/* `url` vem da API, que só aceita https público: nunca é montada aqui. */}
			<a
				href={url}
				target="_blank"
				rel="noopener noreferrer"
				className="rounded-lg font-medium underline outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
			>
				{title} <span className="sr-only">(abre em nova aba)</span>
			</a>
		</p>
	);
}
