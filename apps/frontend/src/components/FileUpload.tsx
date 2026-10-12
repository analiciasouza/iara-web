import { Upload } from "lucide-react";
import { type ComponentProps, type DragEvent, useId, useState } from "react";
import { cn } from "#/lib/utils";

type FileUploadProps = Omit<
	ComponentProps<"input">,
	"type" | "value" | "onChange" | "multiple"
> & {
	/** Arquivo escolhido e ainda não enviado; `null` quando não há. */
	file: File | null;
	onFileChange: (file: File) => void;
	/** Envio em andamento: o `fetch` não informa percentual, então é indeterminado. */
	isUploading?: boolean;
};

/**
 * Área de envio de um arquivo, por arrastar ou pelo seletor do dispositivo.
 * O `<input type="file">` nativo cobre a área inteira: clique, teclado e soltar
 * arquivo chegam a ele, sem reimplementar o controle.
 */
export default function FileUpload({
	file,
	onFileChange,
	isUploading = false,
	className,
	"aria-describedby": describedBy,
	...props
}: FileUploadProps) {
	const hintId = useId();
	const [isDraggingOver, setIsDraggingOver] = useState(false);

	const handleDrop = (event: DragEvent<HTMLInputElement>) => {
		// Sem isto o browser abriria o arquivo solto no lugar da página.
		event.preventDefault();
		setIsDraggingOver(false);
		const droppedFile = event.dataTransfer.files[0];
		if (droppedFile) {
			onFileChange(droppedFile);
		}
	};

	return (
		<div
			data-slot="file-upload"
			data-dragging={isDraggingOver}
			className={cn(
				// O input é invisível: o foco dele aparece na borda da área.
				"relative flex min-h-42 flex-col items-center justify-center gap-2 rounded-lg border border-primary bg-background p-6 text-center transition-[color,box-shadow] has-focus-visible:ring-3 has-focus-visible:ring-ring/40 has-disabled:opacity-50 has-aria-invalid:border-destructive data-[dragging=true]:ring-3 data-[dragging=true]:ring-ring/40",
				className,
			)}
		>
			<Upload aria-hidden="true" className="size-8 text-primary" />
			<p id={hintId} className="text-sm text-foreground">
				Envie o documento arrastando para esta área ou selecionando no seu
				dispositivo.
			</p>
			{file && (
				<p className="text-sm font-medium text-foreground">
					Arquivo selecionado: {file.name}
				</p>
			)}
			{isUploading && (
				<progress
					aria-label="Enviando arquivo…"
					className="h-2 w-full max-w-xs accent-primary"
				/>
			)}
			<input
				type="file"
				data-slot="file-upload-input"
				className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
				aria-describedby={describedBy ? `${hintId} ${describedBy}` : hintId}
				onChange={(event) => {
					const selectedFile = event.target.files?.[0];
					if (selectedFile) {
						onFileChange(selectedFile);
					}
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
