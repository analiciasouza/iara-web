import { Upload } from "lucide-react";
import { type ComponentProps, type DragEvent, useId, useState } from "react";
import { cn } from "#/lib/utils";

type FileUploadProps = Omit<
	ComponentProps<"input">,
	"type" | "value" | "onChange"
> & {
	/**
	 * Recebe os arquivos escolhidos ou soltos, na ordem em que vieram; quem usa
	 * o componente inicia o envio. Sem `multiple`, chega no máximo um.
	 */
	onFilesChange: (files: File[]) => void;
	/** Envio em andamento: o `fetch` não informa percentual, então é indeterminado. */
	isUploading?: boolean;
	/** Instrução da área, lida também como descrição do campo. */
	hint?: string;
	/** O que está sendo enviado agora, anunciado e usado como nome do progresso. */
	uploadingLabel?: string;
};

const DEFAULT_HINT =
	"Envie o documento arrastando para esta área ou selecionando no seu dispositivo.";
const DEFAULT_UPLOADING_LABEL = "Enviando arquivo…";

/**
 * Área de envio de arquivo, por arrastar ou pelo seletor do dispositivo.
 * O `<input type="file">` nativo cobre a área inteira: clique, teclado e soltar
 * arquivo chegam a ele, sem reimplementar o controle.
 */
export default function FileUpload({
	onFilesChange,
	isUploading = false,
	hint = DEFAULT_HINT,
	uploadingLabel = DEFAULT_UPLOADING_LABEL,
	multiple = false,
	className,
	"aria-describedby": describedBy,
	...props
}: FileUploadProps) {
	const hintId = useId();
	const [isDraggingOver, setIsDraggingOver] = useState(false);

	const emitFiles = (fileList: FileList | null | undefined) => {
		const files = Array.from(fileList ?? []);
		// Soltar vários arquivos ignora o `multiple`; o seletor já o respeita.
		const accepted = multiple ? files : files.slice(0, 1);
		if (accepted.length > 0) {
			onFilesChange(accepted);
		}
	};

	const handleDrop = (event: DragEvent<HTMLInputElement>) => {
		// Sem isto o browser abriria o arquivo solto no lugar da página.
		event.preventDefault();
		setIsDraggingOver(false);
		emitFiles(event.dataTransfer.files);
	};

	return (
		<div
			data-slot="file-upload"
			data-dragging={isDraggingOver}
			className={cn(
				// O input é invisível: o foco dele aparece na borda da área.
				"relative flex min-h-43.75 flex-col items-center justify-center gap-4 rounded-2xl border border-primary bg-background p-6 text-center transition-[color,box-shadow] has-focus-visible:ring-3 has-focus-visible:ring-ring/40 has-disabled:opacity-50 has-aria-invalid:border-destructive data-[dragging=true]:ring-3 data-[dragging=true]:ring-ring/40",
				className,
			)}
		>
			<Upload aria-hidden="true" className="size-15 text-primary" />
			<p id={hintId} className="text-xl text-foreground">
				{hint}
			</p>
			{/* A região existe antes do envio: só assim o início dele é anunciado. */}
			<output className="sr-only">{isUploading ? uploadingLabel : ""}</output>
			{isUploading && (
				<progress
					aria-label={uploadingLabel}
					className="h-2 w-full max-w-xs accent-primary"
				/>
			)}
			<input
				type="file"
				data-slot="file-upload-input"
				multiple={multiple}
				className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
				aria-describedby={describedBy ? `${hintId} ${describedBy}` : hintId}
				onChange={(event) => {
					emitFiles(event.target.files);
					// Limpar o valor nativo permite escolher o mesmo arquivo de novo.
					event.target.value = "";
				}}
				onDragEnter={() => setIsDraggingOver(true)}
				onDragOver={(event) => event.preventDefault()}
				onDragLeave={() => setIsDraggingOver(false)}
				onDrop={handleDrop}
				{...props}
			/>
		</div>
	);
}
