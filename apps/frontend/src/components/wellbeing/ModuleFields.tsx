import { ChevronDown } from "lucide-react";
import { type ReactNode, useEffect, useId, useState } from "react";
import { useFormContext } from "react-hook-form";
import type { WellbeingCategory } from "#/api/wellbeing";
import { Button } from "#/components/ui/button";
import {
	Collapsible,
	CollapsibleContent,
	CollapsibleTrigger,
} from "#/components/ui/collapsible";
import {
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
} from "#/components/ui/form";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { RadioGroup, RadioGroupItem } from "#/components/ui/radio-group";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { Textarea } from "#/components/ui/textarea";
import { MODULE_PUBLICATION_LABELS } from "./module-labels";
import type { ModuleValues } from "./module-schema";

// O Select do Radix só trabalha com string; o formulário guarda o booleano da API.
const PUBLISHED_OPTION = "published";
const DRAFT_OPTION = "draft";

type ModuleFieldsProps = {
	categories: WellbeingCategory[];
	/** O select "Visibilidade" é cinza no cadastro e verde na edição, como no design. */
	isEditing: boolean;
};

/** Dados do conteúdo: título, resumo, texto, categoria e visibilidade. */
export function ModuleFields({ categories, isEditing }: ModuleFieldsProps) {
	const { control } = useFormContext<ModuleValues>();
	const categoryLabelId = useId();
	const visibilityVariant = isEditing ? "filled-primary" : "filled-secondary";

	return (
		<>
			<FormField
				control={control}
				name="title"
				render={({ field }) => (
					<FormItem>
						<FormLabel variant="field">Título</FormLabel>
						<FormControl>
							<Input autoComplete="off" {...field} />
						</FormControl>
						<FormMessage />
					</FormItem>
				)}
			/>
			<FormField
				control={control}
				name="summary"
				render={({ field }) => (
					<FormItem>
						<FormLabel variant="field">Resumo</FormLabel>
						<FormControl>
							<Input autoComplete="off" {...field} />
						</FormControl>
						<FormMessage />
					</FormItem>
				)}
			/>
			<FormField
				control={control}
				name="body"
				render={({ field }) => (
					<FormItem>
						<FormLabel variant="field">Conteúdo (Markdown)</FormLabel>
						<FormControl>
							<Textarea {...field} />
						</FormControl>
						<FormMessage />
					</FormItem>
				)}
			/>
			<div className="grid items-start gap-4 md:grid-cols-2">
				<FormField
					control={control}
					name="category"
					render={({ field, fieldState }) => (
						<FormItem>
							{/* Nome do grupo: `label` só nomeia um controle, e aqui são vários. */}
							<Label asChild variant="field" data-error={!!fieldState.error}>
								<span id={categoryLabelId}>Categoria</span>
							</Label>
							<FormControl>
								<RadioGroup
									ref={field.ref}
									aria-labelledby={categoryLabelId}
									value={field.value}
									onValueChange={field.onChange}
									onBlur={field.onBlur}
									// Meia largura: duas opções por linha em vez das quatro do frame.
									className="gap-y-2 lg:grid-cols-2"
								>
									{categories.map((category) => (
										<CategoryOption key={category.id} category={category} />
									))}
								</RadioGroup>
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				<FormField
					control={control}
					name="is_published"
					render={({ field }) => (
						<FormItem className="w-full max-w-85.75">
							<FormLabel variant="field">Visibilidade</FormLabel>
							<Select
								value={field.value ? PUBLISHED_OPTION : DRAFT_OPTION}
								onValueChange={(option) =>
									field.onChange(option === PUBLISHED_OPTION)
								}
							>
								<FormControl>
									<SelectTrigger
										ref={field.ref}
										variant={visibilityVariant}
										onBlur={field.onBlur}
									>
										<SelectValue />
									</SelectTrigger>
								</FormControl>
								<SelectContent>
									<SelectItem value={PUBLISHED_OPTION}>
										{MODULE_PUBLICATION_LABELS.published}
									</SelectItem>
									<SelectItem value={DRAFT_OPTION}>
										{MODULE_PUBLICATION_LABELS.draft}
									</SelectItem>
								</SelectContent>
							</Select>
							<FormMessage />
						</FormItem>
					)}
				/>
			</div>
		</>
	);
}

/** "Posição", recolhida em "Avançado"; abre sozinha quando há erro nela. */
export function AdvancedFields() {
	const { control, formState } = useFormContext<ModuleValues>();
	const hasPositionError = formState.errors.position !== undefined;
	const [isOpen, setIsOpen] = useState(false);
	// Erro num campo recolhido abre a seção, senão a mensagem ficaria escondida.
	useEffect(() => {
		if (hasPositionError) {
			setIsOpen(true);
		}
	}, [hasPositionError]);

	return (
		<FormSection title="Avançado" open={isOpen} onOpenChange={setIsOpen}>
			<FormField
				control={control}
				name="position"
				render={({ field }) => (
					<FormItem className="w-full max-w-xs">
						<FormLabel variant="field">Posição</FormLabel>
						<FormControl>
							<Input
								type="number"
								inputMode="numeric"
								min={0}
								step={1}
								{...field}
								// Campo vazio vira NaN no formulário; o input precisa de string.
								value={Number.isNaN(field.value) ? "" : field.value}
								onChange={(event) => field.onChange(event.target.valueAsNumber)}
							/>
						</FormControl>
						<FormMessage />
					</FormItem>
				)}
			/>
		</FormSection>
	);
}

type FormSectionProps = {
	title: string;
	open: boolean;
	onOpenChange: (open: boolean) => void;
	children: ReactNode;
};

/** Grupo de campos recolhível, no padrão do "Avançado" do diálogo de modelo de IA. */
function FormSection({
	title,
	open,
	onOpenChange,
	children,
}: FormSectionProps) {
	return (
		<Collapsible open={open} onOpenChange={onOpenChange}>
			<CollapsibleTrigger asChild>
				<Button variant="ghost" className="-ml-4 px-4">
					<ChevronDown
						aria-hidden="true"
						className={
							open
								? "rotate-180 motion-safe:transition-transform"
								: "motion-safe:transition-transform"
						}
					/>
					{title}
				</Button>
			</CollapsibleTrigger>
			<CollapsibleContent className="grid gap-4 pt-2">
				{children}
			</CollapsibleContent>
		</Collapsible>
	);
}

function CategoryOption({ category }: { category: WellbeingCategory }) {
	const optionId = useId();

	return (
		<div className="flex items-center gap-2">
			<RadioGroupItem id={optionId} value={category.id} />
			<Label htmlFor={optionId} variant="option">
				{category.name}
			</Label>
		</div>
	);
}
