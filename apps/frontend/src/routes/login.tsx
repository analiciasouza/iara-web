import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useAuth } from "#/auth/auth-context";
import { ADMIN_ONLY_MESSAGE, AdminOnlyError } from "#/auth/session";
import { hasSession } from "#/auth/storage";
import { Button } from "#/components/ui/button";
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
import { applyApiErrorToForm } from "#/lib/form-errors";

const loginSearchSchema = z.object({
	// Motivo de ter voltado ao login, preenchido pela guarda de rota.
	reason: z.enum(["forbidden"]).optional(),
});

export const Route = createFileRoute("/login")({
	validateSearch: loginSearchSchema,
	beforeLoad: () => {
		if (hasSession()) {
			throw redirect({ to: "/" });
		}
	},
	component: LoginPage,
});

// Só o óbvio é validado no cliente; a validação que vale é a do backend.
const loginFormSchema = z.object({
	email: z.email({ error: "Informe um e-mail válido." }),
	password: z.string().min(1, { error: "Informe a senha." }),
});

type LoginFormValues = z.infer<typeof loginFormSchema>;

const LOGIN_FIELDS = ["email", "password"] as const;

function LoginPage() {
	const { reason } = Route.useSearch();
	const { login } = useAuth();
	const navigate = useNavigate();
	const form = useForm<LoginFormValues>({
		resolver: zodResolver(loginFormSchema),
		defaultValues: { email: "", password: "" },
	});
	const { setError } = form;

	const loginMutation = useMutation({
		mutationFn: login,
		onSuccess: () => navigate({ to: "/" }),
		onError: (error) => {
			if (error instanceof AdminOnlyError) {
				setError("root", { type: "server", message: error.message });
				return;
			}
			applyApiErrorToForm(error, setError, LOGIN_FIELDS);
		},
	});

	useEffect(() => {
		if (reason === "forbidden") {
			setError("root", { type: "server", message: ADMIN_ONLY_MESSAGE });
		}
	}, [reason, setError]);

	return (
		<main className="page-wrap flex justify-center px-4 pt-16 pb-8">
			<section
				aria-labelledby="login-title"
				className="island-shell w-full max-w-sm rounded-2xl p-6 sm:p-8"
			>
				<h1
					id="login-title"
					className="text-2xl font-bold tracking-tight text-[var(--sea-ink)]"
				>
					Entrar no painel
				</h1>
				<p className="mt-2 text-sm text-[var(--sea-ink-soft)]">
					Acesso exclusivo para administradores.
				</p>

				<Form {...form}>
					<form
						noValidate
						className="mt-6 grid gap-4"
						onSubmit={form.handleSubmit((values) =>
							loginMutation.mutate(values),
						)}
					>
						<FormRootMessage />
						<FormField
							control={form.control}
							name="email"
							render={({ field }) => (
								<FormItem>
									<FormLabel>E-mail</FormLabel>
									<FormControl>
										<Input type="email" autoComplete="email" {...field} />
									</FormControl>
									<FormMessage />
								</FormItem>
							)}
						/>
						<FormField
							control={form.control}
							name="password"
							render={({ field }) => (
								<FormItem>
									<FormLabel>Senha</FormLabel>
									<FormControl>
										<Input
											type="password"
											autoComplete="current-password"
											{...field}
										/>
									</FormControl>
									<FormMessage />
								</FormItem>
							)}
						/>
						<Button
							type="submit"
							className="mt-2 w-full"
							disabled={loginMutation.isPending}
						>
							{loginMutation.isPending ? "Entrando…" : "Entrar"}
						</Button>
					</form>
				</Form>
			</section>
		</main>
	);
}
