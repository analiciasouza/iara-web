type StatusNoticeProps = {
	/** Confirmação em pt-BR da última ação concluída; `null` quando não há. */
	message: string | null;
};

/** Confirmação visível de uma mutação concluída, anunciada a leitores de tela. */
export default function StatusNotice({ message }: StatusNoticeProps) {
	return (
		// A região existe antes da mensagem: só assim a mudança é anunciada.
		<output className="block">
			{message && (
				<span className="mb-6 block rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-foreground">
					{message}
				</span>
			)}
		</output>
	);
}
