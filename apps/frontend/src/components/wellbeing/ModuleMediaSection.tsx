import { Trash2, Video } from "lucide-react";
import { useId, useState } from "react";
import { getErrorMessage } from "#/api/errors";
import {
	useDeleteWellbeingMedia,
	useUploadWellbeingMedia,
	useWellbeingModule,
	type WellbeingMedia,
	type WellbeingMediaKind,
} from "#/api/wellbeing";
import imageFileIcon from "#/assets/file-image.png";
import pdfFileIcon from "#/assets/file-pdf.png";
import ConfirmDestructiveDialog from "#/components/ConfirmDestructiveDialog";
import ErrorState from "#/components/ErrorState";
import FileUpload from "#/components/FileUpload";
import { Button } from "#/components/ui/button";
import { Label } from "#/components/ui/label";
import { Skeleton } from "#/components/ui/skeleton";
import { getApiErrorSummary } from "#/lib/form-errors";
import { formatDate, formatFileSize } from "#/lib/format";
import { cn } from "#/lib/utils";
import { checkMediaFile, MEDIA_MAX_BYTES, mediaFileName } from "./media-file";

type ModuleMediaSectionProps = {
	moduleId: string;
	/** Avisa o formulário, que trava o rodapé enquanto houver envio em andamento. */
	onBusyChange: (isBusy: boolean) => void;
	/** Recebe a confirmação em pt-BR da última ação; `null` ao começar outra. */
	onNotice: (message: string | null) => void;
};

/** Anexos de um conteúdo já salvo: envio, lista e remoção. */
export default function ModuleMediaSection({
	moduleId,
	onBusyChange,
	onNotice,
}: ModuleMediaSectionProps) {
	const moduleQuery = useWellbeingModule(moduleId);
	const [mediaToRemove, setMediaToRemove] = useState<WellbeingMedia | null>(
		null,
	);
	const mediaList = moduleQuery.data?.media;

	return (
		<section aria-label="Anexos" className="grid gap-4">
			<MediaUpload
				moduleId={moduleId}
				onBusyChange={onBusyChange}
				onNotice={onNotice}
			/>

			{moduleQuery.isPending && (
				<div className="grid gap-2">
					<output className="sr-only">Carregando anexos…</output>
					<Skeleton className="h-22 w-full" />
					<Skeleton className="h-22 w-full" />
				</div>
			)}

			{/* Falha ao recarregar com a lista já em mãos não tira os anexos da tela. */}
			{!mediaList && moduleQuery.isError && (
				<ErrorState
					message={getErrorMessage(moduleQuery.error)}
					onRetry={() => void moduleQuery.refetch()}
				/>
			)}

			{mediaList?.length === 0 && (
				<p className="text-sm text-foreground">
					Nenhum anexo enviado ainda. Use a área acima para enviar o primeiro.
				</p>
			)}

			{mediaList && mediaList.length > 0 && (
				<ul aria-label="Anexos enviados" className="divide-y divide-border">
					{mediaList.map((media) => (
						<MediaListItem
							key={media.id}
							media={media}
							onRemove={() => {
								onNotice(null);
								setMediaToRemove(media);
							}}
						/>
					))}
				</ul>
			)}

			{mediaToRemove && (
				<RemoveMediaDialog
					moduleId={moduleId}
					media={mediaToRemove}
					onClose={() => setMediaToRemove(null)}
					onSuccess={(message) => {
						onNotice(message);
						setMediaToRemove(null);
					}}
				/>
			)}
		</section>
	);
}

// Mesmo conjunto que `mediaKindFromMimeType` aceita: o seletor do dispositivo já filtra.
const ACCEPTED_FILE_TYPES = "image/*,application/pdf,video/*";

const UPLOAD_HINT =
	"Arraste um ou mais arquivos para esta área ou selecione no seu dispositivo. " +
	`Imagem até ${formatFileSize(MEDIA_MAX_BYTES.IMAGE)}, ` +
	`PDF até ${formatFileSize(MEDIA_MAX_BYTES.PDF)} ` +
	`e vídeo até ${formatFileSize(MEDIA_MAX_BYTES.VIDEO)}.`;

type QueuedFile = { file: File; kind: WellbeingMediaKind };

type MediaUploadProps = Pick<
	ModuleMediaSectionProps,
	"moduleId" | "onBusyChange" | "onNotice"
>;

/**
 * Envio direto: escolher ou soltar já inicia o upload. Vários arquivos vão um
 * por vez, para o progresso dizer qual está subindo e uma recusa não derrubar
 * os outros.
 */
function MediaUpload({ moduleId, onBusyChange, onNotice }: MediaUploadProps) {
	const inputId = useId();
	const errorId = useId();
	const uploadMedia = useUploadWellbeingMedia();
	const [errors, setErrors] = useState<string[]>([]);
	const [uploadingLabel, setUploadingLabel] = useState<string | null>(null);

	const uploadFiles = async (files: File[]) => {
		onNotice(null);
		setErrors([]);
		// Com um arquivo só, a mensagem dispensa o nome: ele é o que acabou de ser escolhido.
		const describeFailure = (file: File, message: string) =>
			files.length > 1 ? `${file.name}: ${message}` : message;
		const failures: string[] = [];
		const queue: QueuedFile[] = [];
		for (const file of files) {
			const check = checkMediaFile(file);
			if (check.ok) {
				queue.push({ file, kind: check.kind });
			} else {
				failures.push(describeFailure(file, check.error));
			}
		}

		const sentNames: string[] = [];
		if (queue.length > 0) {
			onBusyChange(true);
		}
		for (const [index, { file, kind }] of queue.entries()) {
			setUploadingLabel(
				queue.length > 1
					? `Enviando ${file.name} (${index + 1} de ${queue.length})…`
					: `Enviando ${file.name}…`,
			);
			try {
				await uploadMedia.mutateAsync({ moduleId, kind, file });
				sentNames.push(file.name);
			} catch (error) {
				failures.push(describeFailure(file, getApiErrorSummary(error)));
			}
		}
		if (queue.length > 0) {
			setUploadingLabel(null);
			onBusyChange(false);
		}

		setErrors(failures);
		if (sentNames.length === 1) {
			onNotice(`Anexo ${sentNames[0]} enviado.`);
		} else if (sentNames.length > 1) {
			onNotice(`${sentNames.length} anexos enviados.`);
		}
	};

	const isUploading = uploadingLabel !== null;

	return (
		<div className="grid gap-2">
			<Label htmlFor={inputId} variant="field">
				Adicionar anexo/imagem
			</Label>
			<FileUpload
				id={inputId}
				accept={ACCEPTED_FILE_TYPES}
				multiple
				hint={UPLOAD_HINT}
				onFilesChange={(files) => void uploadFiles(files)}
				disabled={isUploading}
				isUploading={isUploading}
				uploadingLabel={uploadingLabel ?? undefined}
				aria-invalid={errors.length > 0}
				aria-describedby={errors.length > 0 ? errorId : undefined}
			/>
			<UploadErrors id={errorId} errors={errors} />
		</div>
	);
}

function UploadErrors({ id, errors }: { id: string; errors: string[] }) {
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
			<p>Alguns arquivos não foram enviados:</p>
			<ul className="list-disc pl-5">
				{errors.map((message) => (
					<li key={message}>{message}</li>
				))}
			</ul>
		</div>
	);
}

const THUMBNAIL_CLASS = "size-18 shrink-0 rounded-lg";

/**
 * Imagem mostra o próprio arquivo, com o ícone do Figma se ele não carregar;
 * PDF, o ícone do Figma; vídeo, um ícone do lucide (sem ícone no design).
 * Tudo decorativo: o nome do arquivo, ao lado, já identifica o anexo.
 */
function MediaThumbnail({ media }: { media: WellbeingMedia }) {
	const [hasPreviewFailed, setHasPreviewFailed] = useState(false);

	if (media.kind === "IMAGE" && !hasPreviewFailed) {
		return (
			<img
				src={media.file}
				alt=""
				loading="lazy"
				onError={() => setHasPreviewFailed(true)}
				className={cn(THUMBNAIL_CLASS, "bg-background object-cover")}
			/>
		);
	}
	if (media.kind === "VIDEO") {
		return (
			<span
				className={cn(
					THUMBNAIL_CLASS,
					"flex items-center justify-center bg-background text-primary",
				)}
			>
				<Video aria-hidden="true" className="size-9" />
			</span>
		);
	}
	return (
		<img
			src={media.kind === "PDF" ? pdfFileIcon : imageFileIcon}
			alt=""
			className={cn(THUMBNAIL_CLASS, "object-contain")}
		/>
	);
}

/** "Enviado dia 05/03/2026 · 2,4 MB · 8 páginas", com o que a API souber. */
function mediaDetails(media: WellbeingMedia): string {
	const details = [`Enviado dia ${formatDate(media.created_at)}`];
	// `null` na mídia enviada antes de o backend calcular tamanho e páginas.
	if (media.size_bytes != null) {
		details.push(formatFileSize(media.size_bytes));
	}
	if (media.page_count != null) {
		details.push(
			media.page_count === 1 ? "1 página" : `${media.page_count} páginas`,
		);
	}
	return details.join(" · ");
}

type MediaListItemProps = { media: WellbeingMedia; onRemove: () => void };

function MediaListItem({ media, onRemove }: MediaListItemProps) {
	const name = mediaFileName(media.file);

	return (
		<li className="flex items-center gap-4 py-2">
			<MediaThumbnail media={media} />
			<div className="min-w-0 flex-1">
				{/* `file` é a URL que a API devolve: o caminho nunca é montado aqui. */}
				<a
					href={media.file}
					target="_blank"
					rel="noreferrer"
					className="block truncate rounded-lg text-xl font-medium text-foreground outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
				>
					{name} <span className="sr-only">(abre em nova aba)</span>
				</a>
				<p className="mt-2 text-sm text-muted-foreground">
					{mediaDetails(media)}
				</p>
			</div>
			<Button
				variant="ghost-destructive"
				size="icon-lg"
				aria-label={`Remover anexo ${name}`}
				onClick={onRemove}
			>
				<Trash2 aria-hidden="true" />
			</Button>
		</li>
	);
}

type RemoveMediaDialogProps = {
	moduleId: string;
	media: WellbeingMedia;
	onClose: () => void;
	onSuccess: (message: string) => void;
};

function RemoveMediaDialog({
	moduleId,
	media,
	onClose,
	onSuccess,
}: RemoveMediaDialogProps) {
	const deleteMedia = useDeleteWellbeingMedia();
	const name = mediaFileName(media.file);

	return (
		<ConfirmDestructiveDialog
			title="Remover anexo"
			description={
				<>
					O anexo "{name}" será removido do conteúdo. Esta ação não pode ser
					desfeita.
				</>
			}
			confirmLabel="Remover"
			pendingLabel="Removendo…"
			isPending={deleteMedia.isPending}
			errorMessage={
				deleteMedia.isError ? getErrorMessage(deleteMedia.error) : undefined
			}
			onConfirm={() =>
				deleteMedia.mutate(
					{ moduleId, mediaId: media.id },
					{ onSuccess: () => onSuccess(`Anexo ${name} removido.`) },
				)
			}
			onClose={onClose}
		/>
	);
}
