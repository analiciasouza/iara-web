import { useId } from "react";
import { useInstitutions } from "#/api/institutions";
import type { ReportFilters } from "#/api/query-keys";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";

// O Select do Radix não aceita valor vazio: "todas" vira um valor próprio.
const ALL_INSTITUTIONS = "all";

type ReportFiltersFormProps = {
	filters: ReportFilters;
	/** Mensagem do período inválido, mostrada na data final. */
	periodError: string | undefined;
	onChange: (changes: Partial<ReportFilters>) => void;
};

/** Período e instituição; cada mudança vai direto para a URL e refaz os relatórios. */
export default function ReportFiltersForm({
	filters,
	periodError,
	onChange,
}: ReportFiltersFormProps) {
	const startId = useId();
	const endId = useId();
	const endErrorId = useId();
	const institutionId = useId();
	const institutions = useInstitutions();

	return (
		<section
			aria-label="Filtros"
			className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
		>
			<div className="grid gap-2">
				<Label htmlFor={startId}>Data inicial</Label>
				<Input
					id={startId}
					type="date"
					value={filters.startDate}
					onChange={(event) => onChange({ startDate: event.target.value })}
				/>
			</div>
			<div className="grid gap-2">
				<Label htmlFor={endId}>Data final</Label>
				<Input
					id={endId}
					type="date"
					value={filters.endDate}
					aria-invalid={periodError ? true : undefined}
					aria-describedby={periodError ? endErrorId : undefined}
					onChange={(event) => onChange({ endDate: event.target.value })}
				/>
				{periodError && (
					<p id={endErrorId} className="text-sm text-destructive">
						{periodError}
					</p>
				)}
			</div>
			<div className="grid gap-2">
				<Label htmlFor={institutionId}>Instituição</Label>
				<Select
					value={filters.institution ?? ALL_INSTITUTIONS}
					onValueChange={(value) =>
						onChange({
							institution: value === ALL_INSTITUTIONS ? undefined : value,
						})
					}
				>
					<SelectTrigger id={institutionId}>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={ALL_INSTITUTIONS}>
							Todas as instituições
						</SelectItem>
						{/* Inativas entram: o histórico delas continua valendo no relatório. */}
						{institutions.data?.results.map((institution) => (
							<SelectItem key={institution.id} value={institution.id}>
								{institution.name}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</div>
		</section>
	);
}
