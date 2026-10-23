import type { ReactNode } from "react";
import iaraLogo from "#/assets/iara-logo.svg";
import loginIllustration from "#/assets/login-illustration.png";

/**
 * Estrutura do Login: ilustração à esquerda e o formulário numa coluna branca
 * à direita. Em tela estreita (não desenhada) só a coluna do formulário fica.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
	return (
		<div className="flex min-h-screen bg-card">
			<div className="hidden flex-1 items-center justify-center bg-auth-illustration p-12 lg:flex">
				<img
					src={loginIllustration}
					alt=""
					className="h-auto w-full max-w-145.5 object-contain"
				/>
			</div>
			<main className="flex w-full shrink-0 items-center justify-center bg-card px-4 py-12 lg:w-150">
				<div className="flex w-full max-w-84 flex-col items-center gap-4">
					<img src={iaraLogo} alt="IARA" width={170} height={51.7391} />
					{children}
				</div>
			</main>
		</div>
	);
}
