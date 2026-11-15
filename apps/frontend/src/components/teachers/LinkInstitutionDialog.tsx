import { zodResolver } from "@hookform/resolvers/zod";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { getErrorMessage } from "#/api/errors";
import {
	type Institution,
	useCreateInstitution,
	useCreateMembership,
	useInstitutions,
} from "#/api/institutions";
import type { Teacher } from "#/api/teachers";
import ErrorState from "#/components/ErrorState";
import FormActions from "#/components/FormActions";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
	FormRootMessage,
} from "#/components/ui/form";
import { Input } from "#/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "#/components/ui/select";
import { Skeleton } from "#/components/ui/skeleton";
import { applyApiErrorToForm } from "#/lib/form-errors";

type LinkInstitutionDialogProps = {
	teacher: Teacher;
	onClose: () => void;
	/** Recebe a confirmação em pt-BR para a tela exibir. */
	onSuccess: (message: string) => void;
};

/**
 * Vincula o professor a uma instituição (`POST /institutions/{id}/memberships/`)
 * e lista as que ele já tem. Também cadastra instituição sem sair do diálogo.
 * Montar só enquanto aberto.
 */
export default function LinkInstitutionDialog({
	teacher,
	onClose,
	onSuccess,
}: LinkInstitutionDialogProps) {
	const institutions = useInstitutions();
	const createInstitution = useCreateInstitution();
	const createMembership = useCreateMembership();
	const [isCreating, setIsCreating] = useState(false);
	const [selectedId, setSelectedId] = useState("");

	const isSubmitting =
		createInstitution.isPending || createMembership.isPending;
	// Instituição desativada não aceita vínculo novo: o backend recusaria.
	const options = institutions.data?.results.filter(
		(institution) => institution.is_active,
	);

	return (
		<Dialog
			open
			onOpenChange={(open) => {
				// Com o envio em andamento, fechar esconderia o resultado dele.
				if (!open && !isSubmitting) {
					onClose();
				}
			}}
		>
			<DialogContent>
				<DialogHeader>
					<DialogTitle>Vincular a instituição</DialogTitle>
					<DialogDescription>
						Escolha a instituição de {teacher.name} ({teacher.email}).
					</DialogDescription>
				</DialogHeader>

				{institutions.isPending && (
					<div className="grid gap-2">
						<output className="sr-only">Carregando instituições…</output>
						<Skeleton className="h-5 w-32" />
						<Skeleton className="h-10 w-full" />
					</div>
				)}

				{/* Falha ao recarregar com a lista já em mãos não tira o formulário da tela. */}
				{!options && institutions.isError && (
					<ErrorState
						message={getErrorMessage(institutions.error)}
						onRetry={() => void institutions.refetch()}
					/>
				)}

				{/* Sem instituição cadastrada não há o que escolher: o cadastro vem primeiro. */}
				{options && (isCreating || options.length === 0) && (
					<CreateInstitutionForm
						isFirst={options.length === 0}
						createInstitution={createInstitution}
						onCancel={onClose}
						onBack={() => setIsCreating(false)}
						onCreated={(createdId) => {
							setSelectedId(createdId);
							setIsCreating(false);
						}}
					/>
				)}

				{options && !isCreating && options.length > 0 && (
					<LinkForm
						// A lista recarregada pode chegar antes do id da instituição recém-criada:
						// a chave remonta o formulário já com ela escolhida.
						key={selectedId}
						teacher={teacher}
						options={options}
						defaultInstitutionId={selectedId}
						createMembership={createMembership}
						onCancel={onClose}
						onCreateInstitution={() => setIsCreating(true)}
						onSuccess={onSuccess}
					/>
				)}
			</DialogContent>
		</Dialog>
	);
}

// Só o óbvio é validado no cliente; a validação que vale é a do backend.
const linkSchema = z.object({
	institution_id: z.string().min(1, { error: "Selecione uma instituição." }),
});

type LinkValues = z.infer<typeof linkSchema>;

// `email` e `name` vão no corpo, mas não são campos daqui: erro neles vira alerta.
const LINK_FIELDS = ["institution_id"] as const;

type LinkFormProps = {
	teacher: Teacher;
	options: Institution[];
	/** Instituição recém-cadastrada, já escolhida; vazio quando não há. */
	defaultInstitutionId: string;
	createMembership: ReturnType<typeof useCreateMembership>;
	onCancel: () => void;
	onCreateInstitution: () => void;
	onSuccess: (message: string) => void;
};

function LinkForm({
	teacher,
	options,
	defaultInstitutionId,
	createMembership,
	onCancel,
	onCreateInstitution,
	onSuccess,
}: LinkFormProps) {
	const form = useForm<LinkValues>({
		resolver: zodResolver(linkSchema),
		defaultValues: { institution_id: defaultInstitutionId },
	});

	const submit = ({ institution_id }: LinkValues) =>
		createMembership.mutate(
			{ institutionId: institution_id, teacher },
			{
				onSuccess: () => {
					const institution = options.find(({ id }) => id === institution_id);
					onSuccess(
						`Vínculo de ${teacher.name} com ${institution?.name ?? "a instituição"} registrado.`,
					);
				},
				onError: (error) =>
					applyApiErrorToForm(error, form.setError, LINK_FIELDS),
			},
		);

	return (
		<Form {...form}>
			<form
				noValidate
				className="grid gap-4"
				onSubmit={form.handleSubmit(submit)}
			>
				<FormRootMessage />
				<FormField
					control={form.control}
					name="institution_id"
					render={({ field }) => (
						<FormItem>
							<FormLabel>Instituição</FormLabel>
							<Select value={field.value} onValueChange={field.onChange}>
								<FormControl>
									<SelectTrigger ref={field.ref} onBlur={field.onBlur}>
										<SelectValue placeholder="Selecione uma instituição" />
									</SelectTrigger>
								</FormControl>
								<SelectContent>
									{options.map((institution) => (
										<SelectItem key={institution.id} value={institution.id}>
											{institution.name}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
							<FormMessage />
						</FormItem>
					)}
				/>
				<Button
					variant="ghost"
					className="justify-self-start px-3"
					onClick={onCreateInstitution}
					disabled={createMembership.isPending}
				>
					<Plus aria-hidden="true" />
					Cadastrar nova instituição
				</Button>
				<LinkedInstitutions memberships={teacher.memberships} />
				<FormActions
					submitLabel="Vincular"
					pendingLabel="Vinculando…"
					isPending={createMembership.isPending}
					onCancel={onCancel}
				/>
			</form>
		</Form>
	);
}

type LinkedInstitutionsProps = {
	memberships: Teacher["memberships"];
};

/** Vínculos que o professor já tem; o select não os esconde, então a lista evita repetir. */
function LinkedInstitutions({ memberships }: LinkedInstitutionsProps) {
	return (
		<section aria-labelledby="linked-institutions-title" className="grid gap-2">
			<h3
				id="linked-institutions-title"
				className="text-sm font-medium text-foreground"
			>
				Instituições vinculadas
			</h3>
			{memberships.length === 0 ? (
				<p className="text-sm text-muted-foreground">
					Nenhuma instituição vinculada ainda.
				</p>
			) : (
				<ul className="grid gap-1 text-sm text-foreground">
					{memberships.map(({ id, institution }) => (
						<li key={id}>
							{institution.name}
							{!institution.is_active && (
								<span className="text-muted-foreground"> (desativada)</span>
							)}
						</li>
					))}
				</ul>
			)}
		</section>
	);
}

const createInstitutionSchema = z.object({
	name: z.string().trim().min(1, { error: "Informe o nome da instituição." }),
});

type CreateInstitutionValues = z.infer<typeof createInstitutionSchema>;

const CREATE_INSTITUTION_FIELDS = ["name"] as const;

type CreateInstitutionFormProps = {
	/** Ainda não há instituição: não existe lista para a qual voltar. */
	isFirst: boolean;
	createInstitution: ReturnType<typeof useCreateInstitution>;
	onCancel: () => void;
	onBack: () => void;
	onCreated: (createdId: string) => void;
};

function CreateInstitutionForm({
	isFirst,
	createInstitution,
	onCancel,
	onBack,
	onCreated,
}: CreateInstitutionFormProps) {
	const form = useForm<CreateInstitutionValues>({
		resolver: zodResolver(createInstitutionSchema),
		defaultValues: { name: "" },
	});

	const submit = (values: CreateInstitutionValues) =>
		createInstitution.mutate(values, {
			onSuccess: (created) => onCreated(created.id),
			onError: (error) =>
				applyApiErrorToForm(error, form.setError, CREATE_INSTITUTION_FIELDS),
		});

	return (
		<Form {...form}>
			<form
				noValidate
				className="grid gap-4"
				onSubmit={form.handleSubmit(submit)}
			>
				{isFirst && (
					<p className="text-base text-foreground">
						Nenhuma instituição ativa. Cadastre uma para fazer o vínculo.
					</p>
				)}
				<FormRootMessage />
				<FormField
					control={form.control}
					name="name"
					render={({ field }) => (
						<FormItem>
							<FormLabel>Nome da nova instituição</FormLabel>
							<FormControl>
								<Input autoComplete="off" {...field} />
							</FormControl>
							<FormMessage />
						</FormItem>
					)}
				/>
				{!isFirst && (
					<Button
						variant="ghost"
						className="justify-self-start px-3"
						onClick={onBack}
						disabled={createInstitution.isPending}
					>
						Escolher instituição existente
					</Button>
				)}
				<FormActions
					submitLabel="Cadastrar instituição"
					pendingLabel="Cadastrando…"
					isPending={createInstitution.isPending}
					onCancel={onCancel}
				/>
			</form>
		</Form>
	);
}
