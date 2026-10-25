import { Download } from "lucide-react";
import { getErrorMessage } from "#/api/errors";
import type { ReportFilters } from "#/api/query-keys";
import {
	EXPORT_FILE_TYPES,
	type ExportFileType,
	type ReportExport,
	useExportReport,
} from "#/api/reports";
import { Button } from "#/components/ui/button";

const FILE_TYPES = Object.keys(EXPORT_FILE_TYPES) as ExportFileType[];

type ExportButtonProps = {
	report: ReportExport;
	/** Nome do relatório para o leitor de tela, ex.: "planos de aula". */
	label: string;
	filters: ReportFilters;
	disabled: boolean;
};

/** "Exportar CSV" e "Exportar Excel" com os filtros atuais; o erro aparece logo abaixo. */
export default function ExportButton({
	report,
	label,
	filters,
	disabled,
}: ExportButtonProps) {
	const exportReport = useExportReport(report);
	const exportingType = exportReport.isPending
		? exportReport.variables.fileType
		: undefined;

	return (
		<div className="flex flex-col items-end gap-2">
			<div className="flex flex-wrap justify-end gap-2">
				{FILE_TYPES.map((fileType) => {
					const typeLabel = EXPORT_FILE_TYPES[fileType].label;
					return (
						<Button
							key={fileType}
							variant="outline"
							aria-label={`Exportar ${label} em ${typeLabel}`}
							// Um arquivo por vez: o segundo clique esperaria o primeiro.
							disabled={disabled || exportReport.isPending}
							onClick={() => exportReport.mutate({ filters, fileType })}
						>
							<Download aria-hidden="true" />
							{exportingType === fileType
								? "Exportando…"
								: `Exportar ${typeLabel}`}
						</Button>
					);
				})}
			</div>
			{exportReport.isError && (
				<p role="alert" className="text-sm text-destructive">
					{getErrorMessage(exportReport.error)}
				</p>
			)}
		</div>
	);
}
