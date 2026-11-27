import { useRef } from "react";

/**
 * O Dialog do Radix só devolve o foco ao fechar quando foi aberto por um
 * `Dialog.Trigger`. Os diálogos do painel abrem por estado (ação de linha da
 * tabela, botão do cabeçalho), então quem abriu é guardado aqui e recebe o
 * foco de volta.
 */
export function useReturnFocus() {
	const openerRef = useRef<Element | null>(null);

	return {
		onOpenAutoFocus: () => {
			// Dispara antes de o foco entrar no diálogo: o elemento ativo ainda é quem abriu.
			openerRef.current = document.activeElement;
		},
		onCloseAutoFocus: (event: Event) => {
			const opener = openerRef.current;
			// Quem abriu pode ter saído da tela (ex.: a ação some da linha); aí vale o padrão do Radix.
			if (opener instanceof HTMLElement && opener.isConnected) {
				event.preventDefault();
				opener.focus();
			}
		},
	};
}
