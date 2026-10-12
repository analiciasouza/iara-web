import { zodResolver } from "@hookform/resolvers/zod";
import {
	FileText,
	ImageIcon,
	type LucideIcon,
	Trash2,
	Video,
} from "lucide-react";
import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { getErrorMessage } from "#/api/errors";
import {
	useDeleteWellbeingMedia,
	type useUploadWellbeingMedia,
	useWellbeingModule,
	type WellbeingMedia,
	type WellbeingMediaKind,
} from "#/api/wellbeing";
import ConfirmDestructiveDialog from "#/components/ConfirmDestructiveDialog";
import ErrorState from "#/components/ErrorState";
import FileUpload from "#/components/FileUpload";
import { Button } from "#/components/ui/button";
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
import { Skeleton } from "#/components/ui/skeleton";
import { applyApiErrorToForm } from "#/lib/form-errors";
import { formatDate } from "#/lib/format";
import { MEDIA_KIND_LABELS, mediaDisplayName } from "./module-labels";

type ModuleMediaSectionProps = {
	moduleId: string;
	/** Vem do diálogo, que não pode fechar com um envio em andamento. */
	uploadMedia: ReturnType<typeof useUploadWellbeingMedia>;
	/** Recebe a confirmação em pt-BR da última ação; `null` ao começar outra. */
	onNotice: (message: string | null) => void;
};

/** Anexos de um módulo já salvo: envio, lista e remoção. */
export default function ModuleMediaSection({
	moduleId,
	uploadMedia,
	onNotice,
}: ModuleMediaSectionProps) {
	const moduleQuery = useWellbeingModule(moduleId);
	const [mediaToRemove, setMediaToRemove] = useState<WellbeingMedia | null>(
		null,
	);
	const titleId = useId();
	const mediaList = moduleQuery.data?.media;

	return (
		<section aria-labelledby={titleId} className="grid gap-4">
			<h3 id={titleId} className="text-base font-medium text-foreground">
				Anexos
			</h3>
			<MediaUploadForm
				moduleId={moduleId}
				uploadMedia={uploadMedia}
				onNotice={onNotice}
			/>

			{moduleQuery.isPending && (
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

			{mediaList?.length === 0 && (
				<p className="text-sm text-foreground">
					Nenhum anexo enviado ainda. Use a área acima para enviar o primeiro.
				</p>
			)}

			{mediaList && mediaList.length > 0 && (
				<ul aria-labelledby={titleId}>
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

const MEDIA_KIND_ICONS: Record<WellbeingMediaKind, LucideIcon> = {
	IMAGE: ImageIcon,
	PDF: FileText,
	VIDEO: Video,
};

type MediaListItemProps = { media: WellbeingMedia; onRemove: () => void };

function MediaListItem({ media, onRemove }: MediaListItemProps) {
	const KindIcon = MEDIA_KIND_ICONS[media.kind];
	const name = mediaDisplayName(media);

	return (
		<li className="flex items-center gap-3 border-b border-border py-3">
			<KindIcon
				aria-hidden="true"
				className="size-6 shrink-0 text-foreground"
			/>
			<div className="min-w-0 flex-1">
				{/* `file` é a URL que a API devolve: o caminho nunca é montado aqui. */}
				<a
					href={media.file}
					target="_blank"
					rel="noreferrer"
					className="block truncate rounded-lg text-base text-foreground underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
				>
					{name} <span className="sr-only">(abre em nova aba)</span>
				</a>
				<p className="text-sm text-muted-foreground">
					{MEDIA_KIND_LABELS[media.kind]} · Enviado em{" "}
					{formatDate(media.created_at)}
				</p>
			</div>
			<Button
				variant="ghost-destructive"
				size="icon"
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
	const name = mediaDisplayName(media);

	return (
		<ConfirmDestructiveDialog
			title="Remover anexo"
			description={
				<>
					O anexo "{name}" será removido do módulo. Esta ação não pode ser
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

const MEDIA_KINDS = Object.keys(MEDIA_KIND_LABELS) as WellbeingMediaKind[];

// Só o óbvio é validado no cliente; a validação que vale é a do backend.
// O tipo é escolhido pelo administrador, nunca deduzido do arquivo.
const mediaUploadSchema = z.object({
	kind: z.enum(MEDIA_KINDS, { error: "Selecione o tipo do anexo." }),
	caption: z.string().max(300, {
		error: "A legenda deve ter no máximo 300 caracteres.",
	}),
	file: z.instanceof(File, { error: "Selecione um arquivo." }),
});

type MediaUploadInput = z.input<typeof mediaUploadSchema>;
type MediaUploadValues = z.output<typeof mediaUploadSchema>;

const MEDIA_UPLOAD_FIELDS = ["kind", "caption", "file"] as const;

type MediaUploadFormProps = Pick<
	ModuleMediaSectionProps,
	"moduleId" | "uploadMedia" | "onNotice"
>;

function MediaUploadForm({
	moduleId,
	uploadMedia,
	onNotice,
}: MediaUploadFormProps) {
	const form = useForm<MediaUploadInput, unknown, MediaUploadValues>({
		resolver: zodResolver(mediaUploadSchema),
		defaultValues: { caption: "" },
	});

	const submit = (values: MediaUploadValues) => {
		onNotice(null);
		uploadMedia.mutate(
			{ moduleId, ...values },
			{
				onSuccess: () => {
					form.reset();
					onNotice(`Anexo ${values.file.name} enviado.`);
				},
				onError: (error) =>
					applyApiErrorToForm(error, form.setError, MEDIA_UPLOAD_FIELDS),
			},
		);
	};

	return (
		<Form {...form}>
			<form
				noValidate
				className="grid gap-4"
				onSubmit={form.handleSubmit(submit)}
			>
				<FormRootMessage />
				<FormField
					control={form.control}
					name="kind"
					render={({ field }) => (
						<FormItem>
							<FormLabel>Tipo</FormLabel>
							<Select value={field.value ?? ""} onValueChange={field.onChange}>
								<FormControl>
									<SelectTrigger ref={field.ref} onBlur={field.onBlur}>
										<SelectValue placeholder="Selecione o tipo" />
									</SelectTrigger>
								</FormControl>
								<SelectContent>
									{MEDIA_KINDS.map((kind) => (
										<SelectItem key={kind} value={kind}>
											{MEDIA_KIND_LABELS[kind]}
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
					name="caption"
					render={({ field }) => (
						<FormItem>
							<FormLabel>Legenda (opcional)</FormLabel>
							<FormControl>
								<Input autoComplete="off" {...field} />
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={form.control}
					name="file"
					render={({ field }) => (
						<FormItem>
							<FormLabel>Adicionar anexo</FormLabel>
							<FormControl>
								<FileUpload
									ref={field.ref}
									file={field.value ?? null}
									onFileChange={field.onChange}
									onBlur={field.onBlur}
									disabled={uploadMedia.isPending}
									isUploading={uploadMedia.isPending}
								/>
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<Button
					type="submit"
					variant="outline"
					className="justify-self-end"
					disabled={uploadMedia.isPending}
				>
					{uploadMedia.isPending ? "Enviando…" : "Enviar anexo"}
				</Button>
			</form>
		</Form>
	);
}
