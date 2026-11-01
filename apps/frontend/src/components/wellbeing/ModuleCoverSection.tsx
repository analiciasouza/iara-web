import { Trash2 } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { getErrorMessage } from "#/api/errors";
import {
	useRemoveWellbeingCover,
	useSetWellbeingCover,
	useWellbeingModule,
} from "#/api/wellbeing";
import ConfirmDestructiveDialog from "#/components/ConfirmDestructiveDialog";
import FileUpload from "#/components/FileUpload";
import { Button } from "#/components/ui/button";
import { Label } from "#/components/ui/label";
import { Skeleton } from "#/components/ui/skeleton";
import { getApiErrorSummary } from "#/lib/form-errors";
import { formatFileSize } from "#/lib/format";
import {
	COVER_CONTENT_TYPES,
	COVER_MAX_BYTES,
	coverFileError,
} from "./media-file";

const COVER_HINT =
	"Arraste uma imagem para esta área ou selecione no seu dispositivo. " +
	`JPEG, PNG ou WebP de até ${formatFileSize(COVER_MAX_BYTES)}, ` +
	"de preferência na horizontal (16:9).";

type ModuleCoverSectionProps = {
	moduleId: string;
	/** Avisa o formulário, que trava o rodapé enquanto a capa sobe. */
	onBusyChange: (isBusy: boolean) => void;
	/** Recebe a confirmação em pt-BR da última ação; `null` ao começar outra. */
	onNotice: (message: string | null) => void;
};

/**
 * Capa do conteúdo já salvo: prévia, envio e remoção. É a imagem do card do
 * conteúdo no app; sem ela, o card aparece sem imagem.
 */
export default function ModuleCoverSection({
	moduleId,
	onBusyChange,
	onNotice,
}: ModuleCoverSectionProps) {
	const inputId = useId();
	const errorId = useId();
	// Mesma consulta da área de anexos: o erro de carregamento, com o "Tentar
	// novamente", já aparece lá; aqui só falta a prévia.
	const moduleQuery = useWellbeingModule(moduleId);
	const setCover = useSetWellbeingCover();
	const [errorMessage, setErrorMessage] = useState<string | null>(null);
	const [isRemoveOpen, setIsRemoveOpen] = useState(false);
	const cover = moduleQuery.data?.cover;

	useEffect(() => {
		onBusyChange(setCover.isPending);
	}, [setCover.isPending, onBusyChange]);

	const upload = ([file]: File[]) => {
		onNotice(null);
		const fileError = coverFileError(file);
		setErrorMessage(fileError);
		if (fileError) {
			return;
		}
		setCover.mutate(
			{ moduleId, file },
			{
				onSuccess: () =>
					onNotice(cover ? "Capa substituída." : "Capa enviada."),
				onError: (error) => setErrorMessage(getApiErrorSummary(error)),
			},
		);
	};

	return (
		<section aria-label="Capa" className="grid gap-4">
			{moduleQuery.isPending && (
				<>
					<output className="sr-only">Carregando capa…</output>
					<Skeleton className="aspect-video w-full max-w-md rounded-2xl" />
				</>
			)}
			{cover && (
				<div className="flex flex-wrap items-end gap-4">
					{/* `cover` é a URL que a API devolve: o caminho nunca é montado aqui. */}
					<img
						src={cover}
						alt="Capa atual do conteúdo"
						className="aspect-video w-full max-w-md rounded-2xl bg-background object-cover"
					/>
					<Button
						variant="ghost-destructive"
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
			{moduleQuery.data && !cover && (
				<p className="text-sm text-foreground">
					Nenhuma capa enviada. Sem capa, o card do conteúdo aparece sem imagem
					no app.
				</p>
			)}

			<div className="grid gap-2">
				<Label htmlFor={inputId} variant="field">
					{cover ? "Trocar capa" : "Adicionar capa"}
				</Label>
				<FileUpload
					id={inputId}
					accept={COVER_CONTENT_TYPES.join(",")}
					hint={COVER_HINT}
					uploadingLabel="Enviando capa…"
					onFilesChange={upload}
					disabled={setCover.isPending}
					isUploading={setCover.isPending}
					aria-invalid={errorMessage !== null}
					aria-describedby={errorMessage ? errorId : undefined}
				/>
				{errorMessage && (
					<p id={errorId} role="alert" className="text-sm text-destructive">
						{errorMessage}
					</p>
				)}
			</div>

			{isRemoveOpen && (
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
