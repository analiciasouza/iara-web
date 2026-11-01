import { useId } from "react";
import type { ApprovalRow } from "#/api/reports";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { formatInteger, formatPercentage } from "#/lib/format";

type ApprovalTableProps = {
	rows: ApprovalRow[];
};

/** Aprovação por versão do prompt e modelo: mostra se um ajuste melhorou os planos. */
export default function ApprovalTable({ rows }: ApprovalTableProps) {
	const titleId = useId();

	return (
		<section aria-labelledby={titleId} className="min-w-0">
			<h3 id={titleId} className="pb-4 text-lg font-medium text-foreground">
				Aprovação por prompt e modelo
			</h3>
			<Table aria-labelledby={titleId}>
				<TableHeader>
					<tr>
						<TableHead>Prompt</TableHead>
						<TableHead>Modelo de IA</TableHead>
						<TableHead>Avaliações</TableHead>
						<TableHead>Bons</TableHead>
						<TableHead>Ruins</TableHead>
						<TableHead>Aprovação</TableHead>
					</tr>
				</TableHeader>
				<TableBody>
					{rows.length === 0 ? (
						<TableRow>
							<TableCell colSpan={6}>Nenhuma avaliação no período.</TableCell>
						</TableRow>
					) : (
						rows.map((row) => (
							<TableRow key={`${row.prompt_version}-${row.model_used}`}>
								<TableCell>{row.prompt_version}</TableCell>
								<TableCell>{row.model_used}</TableCell>
								<TableCell>{formatInteger(row.total)}</TableCell>
								<TableCell>{formatInteger(row.positive)}</TableCell>
								<TableCell>{formatInteger(row.negative)}</TableCell>
								<TableCell>{formatPercentage(row.approval_rate)}</TableCell>
							</TableRow>
						))
					)}
				</TableBody>
			</Table>
		</section>
	);
}
