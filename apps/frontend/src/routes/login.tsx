import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff, Lock, type LucideIcon, Mail } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useAuth } from "#/auth/auth-context";
import { ADMIN_ONLY_MESSAGE, AdminOnlyError } from "#/auth/session";
import { hasSession } from "#/auth/storage";
import AuthLayout from "#/components/AuthLayout";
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
	const [isPasswordVisible, setIsPasswordVisible] = useState(false);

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
		<AuthLayout>
			<div className="grid w-full gap-2 text-center">
				<h1 className="text-auth-title font-semibold text-foreground">
					Entrar
				</h1>
				<p className="text-sm text-label">Acesse o painel de gestão do IARA</p>
			</div>

			<Form {...form}>
				<form
					noValidate
					className="grid w-full gap-8"
					onSubmit={form.handleSubmit((values) => loginMutation.mutate(values))}
				>
					<div className="grid gap-4">
						<FormRootMessage />
						<FormField
							control={form.control}
							name="email"
							render={({ field }) => (
								<FormItem>
									<FormLabel density="comfortable">E-mail</FormLabel>
									<div className="relative">
										<FieldIcon icon={Mail} />
										<FormControl>
											<Input
												density="comfortable"
												type="email"
												autoComplete="email"
												className="pl-11"
												{...field}
											/>
										</FormControl>
									</div>
									<FormMessage />
								</FormItem>
							)}
						/>
						<FormField
							control={form.control}
							name="password"
							render={({ field }) => (
								<FormItem>
									<FormLabel density="comfortable">Senha</FormLabel>
									<div className="relative">
										<FieldIcon icon={Lock} />
										<FormControl>
											<Input
												density="comfortable"
												type={isPasswordVisible ? "text" : "password"}
												autoComplete="current-password"
												className="px-11"
												{...field}
											/>
										</FormControl>
										<Button
											variant="ghost"
											size="icon-lg"
											aria-label="Mostrar senha"
											aria-pressed={isPasswordVisible}
											className="absolute top-0.5 right-0.5"
											onClick={() =>
												setIsPasswordVisible((visible) => !visible)
											}
										>
											{isPasswordVisible ? (
												<EyeOff aria-hidden="true" />
											) : (
												<Eye aria-hidden="true" />
											)}
										</Button>
									</div>
									<FormMessage />
								</FormItem>
							)}
						/>
					</div>
					<Button
						type="submit"
						size="lg"
						className="w-full"
						disabled={loginMutation.isPending}
					>
						{loginMutation.isPending ? "Entrando…" : "Entrar"}
					</Button>
				</form>
			</Form>

			{/* Sem auto-cadastro no MVP: a conta é criada por um administrador. */}
			<p className="mt-4 text-center text-field text-foreground">
				Não tem conta?{" "}
				<span className="text-primary">
					Entre em contato com o desenvolvedor
				</span>
			</p>
		</AuthLayout>
	);
}

/** Ícone decorativo dentro do campo, à esquerda do texto, como no Figma. */
function FieldIcon({ icon: Icon }: { icon: LucideIcon }) {
	return (
		<Icon
			aria-hidden="true"
			className="pointer-events-none absolute top-1/2 left-3 size-6 -translate-y-1/2 text-foreground"
		/>
	);
}
