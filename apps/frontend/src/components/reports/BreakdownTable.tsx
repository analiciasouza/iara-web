import { useId } from "react";
import type { BreakdownRow } from "#/api/reports";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "#/components/ui/table";
import { formatInteger } from "#/lib/format";

type BreakdownTableProps = {
	title: string;
	/** Cabeçalho da primeira coluna, ex.: "Disciplina". */
	label: string;
	rows: BreakdownRow[];
};

/** Recorte pequeno e completo (sem paginação): uma linha por valor do campo. */
export default function BreakdownTable({
	title,
	label,
	rows,
}: BreakdownTableProps) {
	const titleId = useId();

	return (
		<section aria-labelledby={titleId} className="min-w-0">
			<h3 id={titleId} className="pb-4 text-lg font-medium text-foreground">
				{title}
			</h3>
			<Table aria-labelledby={titleId}>
				<TableHeader>
					<tr>
						<TableHead>{label}</TableHead>
						<TableHead>Planos</TableHead>
						<TableHead>Concluídos</TableHead>
					</tr>
				</TableHeader>
				<TableBody>
					{rows.length === 0 ? (
						<TableRow>
							<TableCell colSpan={3}>Nenhum plano no período.</TableCell>
						</TableRow>
					) : (
						rows.map((row) => (
							<TableRow key={row.name}>
								<TableCell>{row.name}</TableCell>
								<TableCell>{formatInteger(row.total)}</TableCell>
								<TableCell>{formatInteger(row.completed)}</TableCell>
							</TableRow>
						))
					)}
				</TableBody>
			</Table>
		</section>
	);
}
