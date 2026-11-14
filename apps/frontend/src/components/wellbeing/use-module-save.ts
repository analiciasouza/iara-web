import { useCallback, useRef, useState } from "react";
import {
	useCreateWellbeingModule,
	useSetWellbeingCover,
	useUpdateWellbeingModule,
	useUploadWellbeingMedia,
	type WellbeingMediaKind,
	type WellbeingModule,
} from "#/api/wellbeing";
import { getApiErrorSummary } from "#/lib/form-errors";
import type { ModuleValues } from "./module-schema";

/** Arquivo escolhido que só sobe no "Salvar"; `error` é a recusa do último envio. */
export type PendingFile = { file: File; error: string | null };
export type PendingMedia = PendingFile & {
	/** Identifica o item na lista: o mesmo arquivo pode ser escolhido duas vezes. */
	key: number;
	kind: WellbeingMediaKind;
};

type UseModuleSaveOptions = {
	module?: WellbeingModule;
	/** Tudo salvo e enviado: recebe a confirmação em pt-BR para a lista exibir. */
	onSuccess: (message: string) => void;
};

/**
 * Estado do formulário de conteúdo e o "Salvar" que encadeia criar/editar →
 * capa → anexos. O conteúdo é salvo antes dos arquivos porque o upload exige o
 * id; arquivo recusado não desfaz o conteúdo salvo e fica na lista para nova
 * tentativa no próximo "Salvar".
 */
export function useModuleSave({ module, onSuccess }: UseModuleSaveOptions) {
	const createModule = useCreateWellbeingModule();
	const updateModule = useUpdateWellbeingModule();
	const setCover = useSetWellbeingCover();
	const uploadMedia = useUploadWellbeingMedia();
	// No cadastro, o id só existe depois do primeiro "Salvar".
	const [savedModule, setSavedModule] = useState(module);
	const [pendingCover, setPendingCover] = useState<PendingFile | null>(null);
	const [pendingMedia, setPendingMedia] = useState<PendingMedia[]>([]);
	const [isSaving, setIsSaving] = useState(false);
	const [progressLabel, setProgressLabel] = useState<string | null>(null);
	const [failureMessage, setFailureMessage] = useState<string | null>(null);
	const nextKey = useRef(0);

	const moduleId = savedModule?.id ?? null;

	const pickCover = (file: File) => setPendingCover({ file, error: null });
	const discardCover = useCallback(() => setPendingCover(null), []);
	const addMedia = (files: File[], kind: WellbeingMediaKind) =>
		setPendingMedia((current) => [
			...current,
			...files.map((file) => {
				nextKey.current += 1;
				return { key: nextKey.current, kind, file, error: null };
			}),
		]);
	const discardMedia = (key: number) =>
		setPendingMedia((current) => current.filter((item) => item.key !== key));

	const uploadPendingFiles = async (targetId: string) => {
		const total = (pendingCover ? 1 : 0) + pendingMedia.length;
		let step = 0;
		const announce = (name: string) => {
			step += 1;
			setProgressLabel(
				total > 1
					? `Enviando ${name} (${step} de ${total})…`
					: `Enviando ${name}…`,
			);
		};

		let failedCover: PendingFile | null = null;
		if (pendingCover) {
			announce(pendingCover.file.name);
			try {
				await setCover.mutateAsync({
					moduleId: targetId,
					file: pendingCover.file,
				});
			} catch (error) {
				failedCover = { ...pendingCover, error: getApiErrorSummary(error) };
			}
		}
		// Um por vez: o progresso diz qual está subindo e uma recusa não derruba os outros.
		const failedMedia: PendingMedia[] = [];
		for (const item of pendingMedia) {
			announce(item.file.name);
			try {
				await uploadMedia.mutateAsync({
					moduleId: targetId,
					kind: item.kind,
					file: item.file,
				});
			} catch (error) {
				failedMedia.push({ ...item, error: getApiErrorSummary(error) });
			}
		}
		setProgressLabel(null);
		return { failedCover, failedMedia };
	};

	/** Rejeita com o erro do backend ao salvar os dados, que o formulário leva aos campos. */
	const save = async (values: ModuleValues) => {
		setFailureMessage(null);
		setIsSaving(true);
		try {
			const saved = moduleId
				? await updateModule.mutateAsync({ id: moduleId, changes: values })
				: await createModule.mutateAsync(values);
			const outcome = moduleId ? "atualizado" : "cadastrado";
			const { failedCover, failedMedia } = await uploadPendingFiles(saved.id);
			const failures = (failedCover ? 1 : 0) + failedMedia.length;
			if (failures === 0) {
				onSuccess(`Conteúdo ${values.title} ${outcome}.`);
				return;
			}
			// O formulário segue aberto, já em edição, só com os arquivos recusados.
			setSavedModule(saved);
			setPendingCover(failedCover);
			setPendingMedia(failedMedia);
			setFailureMessage(
				`Conteúdo ${values.title} ${outcome}, mas ${
					failures === 1
						? "1 arquivo não foi enviado"
						: `${failures} arquivos não foram enviados`
				}. Confira o motivo junto do arquivo e salve de novo para tentar outra vez.`,
			);
		} finally {
			setIsSaving(false);
		}
	};

	return {
		moduleId,
		savedModule,
		pendingCover,
		pickCover,
		discardCover,
		pendingMedia,
		addMedia,
		discardMedia,
		save,
		isSaving,
		progressLabel,
		failureMessage,
	};
}
