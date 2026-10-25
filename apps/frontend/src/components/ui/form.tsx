import { Slot } from "@radix-ui/react-slot";
import { type ComponentProps, createContext, useContext, useId } from "react";
import {
	Controller,
	type ControllerProps,
	type FieldPath,
	type FieldValues,
	FormProvider,
	useFormContext,
	useFormState,
} from "react-hook-form";
import { cn } from "#/lib/utils";
import { Label } from "./label";

// Adaptado do `form` do shadcn/ui: liga o react-hook-form a label, controle e
// mensagem com os ids/aria certos, sem cada tela repetir essa fiação.

const Form = FormProvider;

const FormFieldContext = createContext<{ name: string } | null>(null);
const FormItemContext = createContext<{ id: string } | null>(null);

function FormField<
	TFieldValues extends FieldValues = FieldValues,
	TName extends FieldPath<TFieldValues> = FieldPath<TFieldValues>,
>(props: ControllerProps<TFieldValues, TName>) {
	return (
		<FormFieldContext value={{ name: props.name }}>
			<Controller {...props} />
		</FormFieldContext>
	);
}

function useFormField() {
	const fieldContext = useContext(FormFieldContext);
	const itemContext = useContext(FormItemContext);
	const { getFieldState } = useFormContext();
	const formState = useFormState({ name: fieldContext?.name });

	if (!fieldContext || !itemContext) {
		throw new Error(
			"useFormField precisa estar dentro de <FormField> e <FormItem>.",
		);
	}

	const { id } = itemContext;
	return {
		name: fieldContext.name,
		formItemId: `${id}-form-item`,
		formMessageId: `${id}-form-item-message`,
		...getFieldState(fieldContext.name, formState),
	};
}

function FormItem({ className, ...props }: ComponentProps<"div">) {
	const id = useId();
	return (
		<FormItemContext value={{ id }}>
			<div
				data-slot="form-item"
				className={cn("grid gap-2", className)}
				{...props}
			/>
		</FormItemContext>
	);
}

function FormLabel({ className, ...props }: ComponentProps<typeof Label>) {
	const { error, formItemId } = useFormField();
	return (
		<Label
			data-slot="form-label"
			data-error={!!error}
			className={className}
			htmlFor={formItemId}
			{...props}
		/>
	);
}

function FormControl({
	"aria-describedby": hintId,
	...props
}: ComponentProps<typeof Slot>) {
	const { error, formItemId, formMessageId } = useFormField();
	// A dica do campo (`hintId`), quando houver, soma-se à mensagem de erro.
	const describedBy = [hintId, error ? formMessageId : undefined]
		.filter(Boolean)
		.join(" ");
	return (
		<Slot
			data-slot="form-control"
			id={formItemId}
			aria-describedby={describedBy || undefined}
			aria-invalid={!!error}
			{...props}
		/>
	);
}

function FormMessage({ className, ...props }: ComponentProps<"p">) {
	const { error, formMessageId } = useFormField();
	if (!error?.message) {
		return null;
	}
	return (
		<p
			data-slot="form-message"
			id={formMessageId}
			className={cn("text-sm text-destructive", className)}
			{...props}
		>
			{error.message}
		</p>
	);
}

/** Erro que não pertence a um campo (`errors.root`), ex.: credenciais inválidas. */
function FormRootMessage({ className, ...props }: ComponentProps<"div">) {
	const { errors } = useFormState();
	if (!errors.root?.message) {
		return null;
	}
	return (
		<div
			role="alert"
			data-slot="form-root-message"
			className={cn(
				"rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive",
				className,
			)}
			{...props}
		>
			{errors.root.message}
		</div>
	);
}

export {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
	FormRootMessage,
};
