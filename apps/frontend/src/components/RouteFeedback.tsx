import {
	type ErrorComponentProps,
	Link,
	useRouter,
} from "@tanstack/react-router";
import { getErrorMessage } from "#/api/errors";
import { Button } from "#/components/ui/button";

export function NotFound() {
	return (
		<main className="page-wrap px-4 pb-8 pt-14">
			<h1 className="text-2xl font-bold text-[var(--sea-ink)]">
				Página não encontrada
			</h1>
			<p className="mt-3 text-[var(--sea-ink-soft)]">
				O endereço acessado não existe. <Link to="/">Voltar ao início</Link>.
			</p>
		</main>
	);
}

export function RouteError({ error, reset }: ErrorComponentProps) {
	const router = useRouter();

	async function retry() {
		await router.invalidate();
		reset();
	}

	return (
		<main className="page-wrap px-4 pb-8 pt-14">
			<h1 className="text-2xl font-bold text-[var(--sea-ink)]">
				Algo deu errado
			</h1>
			<p role="alert" className="mt-3 text-[var(--sea-ink-soft)]">
				{getErrorMessage(error)}
			</p>
			<Button className="mt-6" onClick={retry}>
				Tentar novamente
			</Button>
		</main>
	);
}
