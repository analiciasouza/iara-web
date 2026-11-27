import type { ConnectionCheck } from "#/api/ai-providers";
import { formatInteger } from "#/lib/format";

type ConnectionTestResultProps = {
	result: ConnectionCheck | undefined;
	/** Erro do teste, já em pt-BR. */
	errorMessage: string | undefined;
};

/** Resultado de "Testar conexão", anunciado a leitores de tela. */
export default function ConnectionTestResult({
	result,
	errorMessage,
}: ConnectionTestResultProps) {
	return (
		<>
			{/* A região existe antes do resultado: só assim a mudança é anunciada. */}
			<output className="block">
				{result && (
					<span className="block rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-foreground">
						Conexão ok: {result.model} respondeu em{" "}
						{formatInteger(result.latency_ms)} ms (
						{formatInteger(result.input_tokens)} tokens de entrada,{" "}
						{formatInteger(result.output_tokens)} de saída).
					</span>
				)}
			</output>
			{errorMessage && (
				<p
					role="alert"
					className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
				>
					{errorMessage}
				</p>
			)}
		</>
	);
}
