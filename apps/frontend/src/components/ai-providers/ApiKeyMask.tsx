import { TriangleAlert } from "lucide-react";
import { MASK, maskedApiKey } from "./provider-labels";

/** Chave mascarada; `null` é chave salva que o servidor não consegue decriptar. */
export default function ApiKeyMask({ last4 }: { last4: string | null }) {
	if (last4 === null) {
		return (
			<span className="inline-flex items-center gap-1 text-destructive">
				<TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
				Chave ilegível, cadastre de novo
			</span>
		);
	}
	const masked = maskedApiKey(last4);
	return (
		<>
			{/* Os pontos não dizem nada lidos em voz alta. */}
			<span aria-hidden="true">{masked}</span>
			<span className="sr-only">
				{masked === MASK ? "chave curta, oculta" : `terminada em ${last4}`}
			</span>
		</>
	);
}
