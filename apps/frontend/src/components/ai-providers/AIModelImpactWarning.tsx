import { TriangleAlert } from "lucide-react";

/**
 * Aviso permanente da seção: a tela altera a geração de planos de todos os
 * professores, então o texto é estático, não uma resposta a uma ação.
 */
export default function AIModelImpactWarning() {
	return (
		<div className="flex gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-foreground">
			<TriangleAlert
				aria-hidden="true"
				className="mt-0.5 size-5 shrink-0 text-destructive"
			/>
			<div className="grid gap-1">
				<p className="font-semibold">
					Atenção: as alterações nesta seção podem mudar o uso do aplicativo
					para todos os professores.
				</p>
				<p>
					O modelo em uso gera os planos de aula solicitados no aplicativo.
					Trocar, ativar ou editar um modelo muda a qualidade dos planos, o
					tempo de resposta e o custo a partir da próxima geração. Uma chave,
					URL ou modelo incorreto faz a geração de planos falhar para todos os
					professores até ser corrigido. Planos já gerados não são alterados.
				</p>
			</div>
		</div>
	);
}
