import { Trash2, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { getErrorMessage } from "#/api/errors";
import { useRemoveWellbeingCover, useWellbeingModule } from "#/api/wellbeing";
import ConfirmDestructiveDialog from "#/components/ConfirmDestructiveDialog";
import FileUpload from "#/components/FileUpload";
import { Button } from "#/components/ui/button";
import { Label } from "#/components/ui/label";
import { Skeleton } from "#/components/ui/skeleton";
import { formatFileSize } from "#/lib/format";
import {
	COVER_CONTENT_TYPES,
	COVER_MAX_BYTES,
	coverFileError,
} from "./media-file";
import type { PendingFile } from "./use-module-save";

const COVER_HINT = `Arraste ou clique para escolher. JPEG, PNG ou WebP até ${formatFileSize(COVER_MAX_BYTES)}, de preferência 16:9. A capa é enviada ao salvar.`;

const PREVIEW_CLASS =
	"aspect-video w-full max-w-xs rounded-xl bg-background object-cover";

type ModuleCoverSectionProps = {
	/** Conteúdo já salvo, com a capa atual; `null` no cadastro. */
	moduleId: string | null;
	/** Capa escolhida, enviada só no "Salvar". */
	pendingCover: PendingFile | null;
	onPick: (file: File) => void;
	onDiscard: () => void;
	/** "Salvar" em andamento: a escolha e a remoção travam até terminar. */
	isSaving: boolean;
	/** Recebe a confirmação em pt-BR da remoção; `null` ao começar outra ação. */
	onNotice: (message: string | null) => void;
};

/**
 * Capa do conteúdo: a atual (com remoção) e a escolhida, que só sobe no
 * "Salvar". É a imagem do card do conteúdo no app; sem ela, o card aparece
 * sem imagem.
 */
export default function ModuleCoverSection({
	moduleId,
	pendingCover,
	onPick,
	onDiscard,
	isSaving,
	onNotice,
}: ModuleCoverSectionProps) {
	const inputId = useId();
	const errorId = useId();
	// Mesma consulta da área de anexos: o erro de carregamento, com o "Tentar
	// novamente", já aparece lá; aqui só falta a prévia.
	const moduleQuery = useWellbeingModule(moduleId);
	const [pickError, setPickError] = useState<string | null>(null);
	const [isRemoveOpen, setIsRemoveOpen] = useState(false);
	const savedCover = moduleQuery.data?.cover;
	const isLoadingCover = moduleId !== null && moduleQuery.isPending;
	const hasNoCover = !isLoadingCover && !savedCover && !pendingCover;

	const pick = ([file]: File[]) => {
		onNotice(null);
		const fileError = coverFileError(file);
		setPickError(fileError);
		if (!fileError) {
			onPick(file);
		}
	};

	return (
		<section aria-label="Capa" className="grid gap-3">
			{isLoadingCover && (
				<>
					<output className="sr-only">Carregando capa…</output>
					<Skeleton className="aspect-video w-full max-w-xs rounded-xl" />
				</>
			)}
			{savedCover && (
				<div className="flex flex-wrap items-end gap-4">
					{/* `cover` é a URL que a API devolve: o caminho nunca é montado aqui. */}
					<img
						src={savedCover}
						alt="Capa atual do conteúdo"
						className={PREVIEW_CLASS}
					/>
					<Button
						variant="ghost-destructive"
						disabled={isSaving}
						onClick={() => {
							onNotice(null);
							setIsRemoveOpen(true);
						}}
					>
						<Trash2 aria-hidden="true" />
						Remover capa
					</Button>
				</div>
			)}
			{pendingCover && (
				<PendingCoverPreview
					cover={pendingCover}
					isSaving={isSaving}
					onDiscard={onDiscard}
				/>
			)}
			{hasNoCover && (
				<p className="text-sm text-foreground">
					Sem capa: o card aparece sem imagem no app.
				</p>
			)}

			<div className="grid gap-2">
				<Label htmlFor={inputId} variant="field">
					{savedCover || pendingCover ? "Trocar capa" : "Adicionar capa"}
				</Label>
				<FileUpload
					id={inputId}
					accept={COVER_CONTENT_TYPES.join(",")}
					hint={COVER_HINT}
					onFilesChange={pick}
					disabled={isSaving}
					aria-invalid={pickError !== null}
					aria-describedby={pickError ? errorId : undefined}
				/>
				{pickError && (
					<p id={errorId} role="alert" className="text-sm text-destructive">
						{pickError}
					</p>
				)}
			</div>

			{moduleId && isRemoveOpen && (
				<RemoveCoverDialog
					moduleId={moduleId}
					onClose={() => setIsRemoveOpen(false)}
					onSuccess={() => {
						onNotice("Capa removida.");
						setIsRemoveOpen(false);
					}}
				/>
			)}
		</section>
	);
}

/** URL local do arquivo escolhido, para a prévia antes do envio; revogada ao trocar. */
function useObjectUrl(file: File) {
	const [url, setUrl] = useState<string | null>(null);
	useEffect(() => {
		const objectUrl = URL.createObjectURL(file);
		setUrl(objectUrl);
		return () => URL.revokeObjectURL(objectUrl);
	}, [file]);
	return url;
}

type PendingCoverPreviewProps = {
	cover: PendingFile;
	isSaving: boolean;
	onDiscard: () => void;
};

function PendingCoverPreview({
	cover,
	isSaving,
	onDiscard,
}: PendingCoverPreviewProps) {
	const previewUrl = useObjectUrl(cover.file);
	const errorId = useId();

	return (
		<div className="flex flex-wrap items-end gap-4">
			{previewUrl && (
				<img
					src={previewUrl}
					alt="Nova capa, enviada ao salvar"
					className={PREVIEW_CLASS}
				/>
			)}
			<div className="grid gap-1">
				<p className="text-sm text-foreground">
					<span className="font-medium">{cover.file.name}</span> ·{" "}
					{formatFileSize(cover.file.size)}
				</p>
				{cover.error ? (
					<p id={errorId} className="text-sm text-destructive">
						Não enviada: {cover.error}
					</p>
				) : (
					<p className="text-xs text-muted-foreground">Enviada ao salvar.</p>
				)}
				<Button
					variant="ghost-destructive"
					className="justify-self-start"
					disabled={isSaving}
					aria-describedby={cover.error ? errorId : undefined}
					onClick={onDiscard}
				>
					<X aria-hidden="true" />
					Descartar nova capa
				</Button>
			</div>
		</div>
	);
}

type RemoveCoverDialogProps = {
	moduleId: string;
	onClose: () => void;
	onSuccess: () => void;
};

function RemoveCoverDialog({
	moduleId,
	onClose,
	onSuccess,
}: RemoveCoverDialogProps) {
	const removeCover = useRemoveWellbeingCover();

	return (
		<ConfirmDestructiveDialog
			title="Remover capa"
			description="A capa será removida do conteúdo, que passa a aparecer sem imagem no app. Esta ação não pode ser desfeita."
			confirmLabel="Remover"
			pendingLabel="Removendo…"
			isPending={removeCover.isPending}
			errorMessage={
				removeCover.isError ? getErrorMessage(removeCover.error) : undefined
			}
			onConfirm={() => removeCover.mutate(moduleId, { onSuccess })}
			onClose={onClose}
		/>
	);
}
