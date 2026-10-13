import { Trash2, Video } from "lucide-react";
import { useId, useState } from "react";
import { getErrorMessage } from "#/api/errors";
import {
	useDeleteWellbeingMedia,
	type useUploadWellbeingMedia,
	useWellbeingModule,
	type WellbeingMedia,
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
import { formatDate } from "#/lib/format";
import {
	mediaFileName,
	mediaKindFromMimeType,
	UNSUPPORTED_FILE_MESSAGE,
} from "./media-file";

type ModuleMediaSectionProps = {
	moduleId: string;
	/** Vem do formulário, que trava o rodapé com um envio em andamento. */
	uploadMedia: ReturnType<typeof useUploadWellbeingMedia>;
	/** Recebe a confirmação em pt-BR da última ação; `null` ao começar outra. */
	onNotice: (message: string | null) => void;
};

/** Anexos de um conteúdo já salvo: envio, lista e remoção. */
export default function ModuleMediaSection({
	moduleId,
	uploadMedia,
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
				uploadMedia={uploadMedia}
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

type MediaUploadProps = Pick<
	ModuleMediaSectionProps,
	"moduleId" | "uploadMedia" | "onNotice"
>;

/** Envio direto: escolher ou soltar o arquivo já inicia o upload. */
function MediaUpload({ moduleId, uploadMedia, onNotice }: MediaUploadProps) {
	const inputId = useId();
	const errorId = useId();
	const [errorMessage, setErrorMessage] = useState<string | null>(null);

	const upload = (file: File) => {
		onNotice(null);
		// O backend exige `kind`; sem campo para ele na tela, vem do tipo do arquivo.
		const kind = mediaKindFromMimeType(file.type);
		if (!kind) {
			setErrorMessage(UNSUPPORTED_FILE_MESSAGE);
			return;
		}
		setErrorMessage(null);
		uploadMedia.mutate(
			{ moduleId, kind, file },
			{
				onSuccess: () => onNotice(`Anexo ${file.name} enviado.`),
				onError: (error) => setErrorMessage(getApiErrorSummary(error)),
			},
		);
	};

	return (
		<div className="grid gap-2">
			<Label htmlFor={inputId} variant="field">
				Adicionar anexo/imagem
			</Label>
			<FileUpload
				id={inputId}
				accept={ACCEPTED_FILE_TYPES}
				onFileChange={upload}
				disabled={uploadMedia.isPending}
				isUploading={uploadMedia.isPending}
				aria-invalid={errorMessage !== null}
				aria-describedby={errorMessage ? errorId : undefined}
			/>
			{errorMessage && (
				<p id={errorId} role="alert" className="text-sm text-destructive">
					{errorMessage}
				</p>
			)}
		</div>
	);
}

// Ícones de tipo de arquivo do Figma. Vídeo não tem ícone no design.
const FILE_ICONS = { IMAGE: imageFileIcon, PDF: pdfFileIcon } as const;

function MediaKindIcon({ kind }: Pick<WellbeingMedia, "kind">) {
	if (kind === "VIDEO") {
		return (
			<span className="flex size-18 shrink-0 items-center justify-center rounded-lg bg-background text-primary">
				<Video aria-hidden="true" className="size-9" />
			</span>
		);
	}
	return (
		<img
			src={FILE_ICONS[kind]}
			alt=""
			className="size-18 shrink-0 rounded-lg object-contain"
		/>
	);
}

type MediaListItemProps = { media: WellbeingMedia; onRemove: () => void };

function MediaListItem({ media, onRemove }: MediaListItemProps) {
	const name = mediaFileName(media.file);

	return (
		<li className="flex items-center gap-4 py-2">
			<MediaKindIcon kind={media.kind} />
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
					Enviado dia {formatDate(media.created_at)}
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
