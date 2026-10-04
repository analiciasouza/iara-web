import { render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";
import {
	Form,
	FormControl,
	FormField,
	FormItem,
	FormLabel,
	FormMessage,
	FormRootMessage,
} from "./form";
import { Input } from "./input";

function FieldOutsideItem() {
	const form = useForm({ defaultValues: { email: "" } });
	return (
		<Form {...form}>
			<FormField
				control={form.control}
				name="email"
				render={() => <FormLabel>E-mail</FormLabel>}
			/>
		</Form>
	);
}

function ValidField() {
	const form = useForm({ defaultValues: { email: "" } });
	return (
		<Form {...form}>
			<FormRootMessage />
			<FormField
				control={form.control}
				name="email"
				render={({ field }) => (
					<FormItem>
						<FormLabel>E-mail</FormLabel>
						<FormControl>
							<Input {...field} />
						</FormControl>
						<FormMessage />
					</FormItem>
				)}
			/>
		</Form>
	);
}

describe("primitivos de formulário", () => {
	it("liga label ao controle e não marca campo válido como inválido", () => {
		render(<ValidField />);

		const input = screen.getByLabelText("E-mail");
		expect(input).toHaveAttribute("aria-invalid", "false");
		expect(input).not.toHaveAttribute("aria-describedby");
		expect(screen.queryByRole("alert")).not.toBeInTheDocument();
	});

	it("acusa uso fora de <FormItem>", () => {
		vi.spyOn(console, "error").mockImplementation(() => {});

		expect(() => render(<FieldOutsideItem />)).toThrow(
			"useFormField precisa estar dentro de <FormField> e <FormItem>.",
		);
	});
});
