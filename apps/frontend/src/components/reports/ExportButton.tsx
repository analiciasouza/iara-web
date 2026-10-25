import { Download } from "lucide-react";
import { getErrorMessage } from "#/api/errors";
import type { ReportFilters } from "#/api/query-keys";
import { type ReportExport, useExportReport } from "#/api/reports";
import { Button } from "#/components/ui/button";

type ExportButtonProps = {
	report: ReportExport;
	/** Nome do relatório para o leitor de tela, ex.: "planos de aula". */
	label: string;
	filters: ReportFilters;
	disabled: boolean;
};

/** "Exportar CSV" com os filtros atuais da tela; o erro aparece logo abaixo. */
export default function ExportButton({
	report,
	label,
	filters,
	disabled,
}: ExportButtonProps) {
	const exportReport = useExportReport(report);

	return (
		<div className="flex flex-col items-end gap-2">
			<Button
				variant="outline"
				aria-label={`Exportar ${label} em CSV`}
				disabled={disabled || exportReport.isPending}
				onClick={() => exportReport.mutate(filters)}
			>
				<Download aria-hidden="true" />
				{exportReport.isPending ? "Exportando…" : "Exportar CSV"}
			</Button>
			{exportReport.isError && (
				<p role="alert" className="text-sm text-destructive">
					{getErrorMessage(exportReport.error)}
				</p>
			)}
		</div>
	);
}
