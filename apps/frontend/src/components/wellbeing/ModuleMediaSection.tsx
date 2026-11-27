import { Trash2, Video, X } from "lucide-react";
import { useState } from "react";
import { getErrorMessage } from "#/api/errors";
import {
	useDeleteWellbeingMedia,
	useWellbeingModule,
	type WellbeingMedia,
	type WellbeingMediaKind,
} from "#/api/wellbeing";
import imageFileIcon from "#/assets/file-image.png";
import pdfFileIcon from "#/assets/file-pdf.png";
import ConfirmDestructiveDialog from "#/components/ConfirmDestructiveDialog";
import ErrorState from "#/components/ErrorState";
import { Button } from "#/components/ui/button";
import { Skeleton } from "#/components/ui/skeleton";
import { formatDate, formatFileSize } from "#/lib/format";
import { cn } from "#/lib/utils";
import { mediaFileName } from "./media-file";
import type { PendingMedia } from "./use-module-save";

type ModuleMediaSectionProps = {
	/** Conteúdo já salvo, com os anexos enviados; `null` no cadastro. */
	moduleId: string | null;
	/** Arquivos escolhidos em "Tipo de material", enviados só no "Salvar". */
	pendingMedia: PendingMedia[];
	onDiscard: (key: number) => void;
	/** "Salvar" em andamento: as remoções travam até terminar. */
	isSaving: boolean;
	/** Recebe a confirmação em pt-BR da remoção; `null` ao começar outra ação. */
	onNotice: (message: string | null) => void;
};

/** Anexos do conteúdo: os enviados, com remoção, e os que sobem no "Salvar". */
export default function ModuleMediaSection({
	moduleId,
	pendingMedia,
	onDiscard,
	isSaving,
	onNotice,
}: ModuleMediaSectionProps) {
	const moduleQuery = useWellbeingModule(moduleId);
	const [mediaToRemove, setMediaToRemove] = useState<WellbeingMedia | null>(
		null,
	);
	const mediaList = moduleQuery.data?.media;
	const isLoading = moduleId !== null && moduleQuery.isPending;

	return (
		<section aria-label="Anexos" className="grid gap-3">
			{isLoading && (
				<div className="grid gap-2">
					<output className="sr-only">Carregando anexos…</output>
					<Skeleton className="h-14 w-full" />
					<Skeleton className="h-14 w-full" />
				</div>
			)}

			{/* Falha ao recarregar com a lista já em mãos não tira os anexos da tela. */}
			{!mediaList && moduleQuery.isError && (
				<ErrorState
					message={getErrorMessage(moduleQuery.error)}
					onRetry={() => void moduleQuery.refetch()}
				/>
			)}

			{mediaList?.length === 0 && pendingMedia.length === 0 && (
				<p className="text-sm text-foreground">Nenhum anexo enviado ainda.</p>
			)}

			{mediaList && mediaList.length > 0 && (
				<ul aria-label="Anexos enviados" className="divide-y divide-border">
					{mediaList.map((media) => (
						<MediaListItem
							key={media.id}
							media={media}
							isSaving={isSaving}
							onRemove={() => {
								onNotice(null);
								setMediaToRemove(media);
							}}
						/>
					))}
				</ul>
			)}

			{pendingMedia.length > 0 && (
				<ul aria-label="Anexos a enviar" className="divide-y divide-border">
					{pendingMedia.map((item) => (
						<PendingMediaItem
							key={item.key}
							item={item}
							isSaving={isSaving}
							onDiscard={() => onDiscard(item.key)}
						/>
					))}
				</ul>
			)}

			{moduleId && mediaToRemove && (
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

const THUMBNAIL_CLASS = "size-12 shrink-0 rounded-lg";

/**
 * Imagem mostra o próprio arquivo, com o ícone do Figma se ele não carregar;
 * PDF, o ícone do Figma; vídeo, um ícone do lucide (sem ícone no design).
 * Tudo decorativo: o nome do arquivo, ao lado, já identifica o anexo.
 */
function MediaThumbnail({
	kind,
	previewUrl,
}: {
	kind: WellbeingMediaKind;
	/** Imagem a mostrar no lugar do ícone; ausente nos arquivos ainda não enviados. */
	previewUrl?: string;
}) {
	const [hasPreviewFailed, setHasPreviewFailed] = useState(false);

	if (kind === "IMAGE" && previewUrl && !hasPreviewFailed) {
		return (
			<img
				src={previewUrl}
				alt=""
				loading="lazy"
				onError={() => setHasPreviewFailed(true)}
				className={cn(THUMBNAIL_CLASS, "bg-background object-cover")}
			/>
		);
	}
	if (kind === "VIDEO") {
		return (
			<span
				className={cn(
					THUMBNAIL_CLASS,
					"flex items-center justify-center bg-background text-primary",
				)}
			>
				<Video aria-hidden="true" className="size-6" />
			</span>
		);
	}
	return (
		<img
			src={kind === "PDF" ? pdfFileIcon : imageFileIcon}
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

type MediaListItemProps = {
	media: WellbeingMedia;
	isSaving: boolean;
	onRemove: () => void;
};

function MediaListItem({ media, isSaving, onRemove }: MediaListItemProps) {
	const name = mediaFileName(media.file);

	return (
		<li className="flex items-center gap-3 py-1.5">
			<MediaThumbnail kind={media.kind} previewUrl={media.file} />
			<div className="min-w-0 flex-1">
				{/* `file` é a URL que a API devolve: o caminho nunca é montado aqui. */}
				<a
					href={media.file}
					target="_blank"
					rel="noreferrer"
					className="block truncate rounded-lg text-base font-medium text-foreground outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
				>
					{name} <span className="sr-only">(abre em nova aba)</span>
				</a>
				<p className="mt-0.5 text-xs text-muted-foreground">
					{mediaDetails(media)}
				</p>
			</div>
			<Button
				variant="ghost-destructive"
				size="icon"
				aria-label={`Remover anexo ${name}`}
				disabled={isSaving}
				onClick={onRemove}
			>
				<Trash2 aria-hidden="true" />
			</Button>
		</li>
	);
}

type PendingMediaItemProps = {
	item: PendingMedia;
	isSaving: boolean;
	onDiscard: () => void;
};

/** Arquivo escolhido e ainda não enviado; com recusa do último envio, diz o motivo. */
function PendingMediaItem({
	item,
	isSaving,
	onDiscard,
}: PendingMediaItemProps) {
	const { file, error } = item;

	return (
		<li className="flex items-center gap-3 py-1.5">
			<MediaThumbnail kind={item.kind} />
			<div className="min-w-0 flex-1">
				<p className="truncate text-base font-medium text-foreground">
					{file.name}
				</p>
				{error ? (
					<p className="mt-0.5 text-xs text-destructive">
						Não enviado: {error}
					</p>
				) : (
					<p className="mt-0.5 text-xs text-muted-foreground">
						{formatFileSize(file.size)} · Enviado ao salvar
					</p>
				)}
			</div>
			<Button
				variant="ghost-destructive"
				size="icon"
				aria-label={`Descartar ${file.name}`}
				disabled={isSaving}
				onClick={onDiscard}
			>
				<X aria-hidden="true" />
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
