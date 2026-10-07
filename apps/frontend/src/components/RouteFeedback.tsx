import {
	type ErrorComponentProps,
	Link,
	useRouter,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { getErrorMessage } from "#/api/errors";
import { Button } from "#/components/ui/button";

// Renderizados no lugar da rota que falhou — em geral fora do AdminLayout —,
// por isso trazem o próprio <main>.
function FeedbackPage({
	title,
	children,
}: {
	title: string;
	children: ReactNode;
}) {
	return (
		<main className="flex min-h-screen items-center justify-center bg-background p-8">
			<div className="w-full max-w-lg rounded-3xl bg-card p-8">
				<h1 className="text-2xl font-semibold text-foreground">{title}</h1>
				{children}
			</div>
		</main>
	);
}

export function NotFound() {
	return (
		<FeedbackPage title="Página não encontrada">
			<p className="mt-3 text-base text-foreground">
				O endereço acessado não existe.
			</p>
			<Link
				to="/"
				className="mt-4 inline-block rounded-sm text-primary underline underline-offset-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
			>
				Voltar ao início
			</Link>
		</FeedbackPage>
	);
}

export function RouteError({ error, reset }: ErrorComponentProps) {
	const router = useRouter();

	async function retry() {
		await router.invalidate();
		reset();
	}

	return (
		<FeedbackPage title="Algo deu errado">
			<p role="alert" className="mt-3 text-base text-foreground">
				{getErrorMessage(error)}
			</p>
			<Button className="mt-6" onClick={retry}>
				Tentar novamente
			</Button>
		</FeedbackPage>
	);
}
