import { Button } from "#/components/ui/button";

type ErrorStateProps = {
	/** Mensagem em pt-BR já traduzida do erro (`getErrorMessage`). */
	message: string;
	onRetry: () => void;
};

/** Estado de erro de um bloco que depende de dado do servidor. */
export default function ErrorState({ message, onRetry }: ErrorStateProps) {
	return (
		<div className="flex flex-col items-start gap-4">
			<p role="alert" className="text-base text-foreground">
				{message}
			</p>
			<Button onClick={onRetry}>Tentar novamente</Button>
		</div>
	);
}
