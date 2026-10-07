import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ErrorState from "./ErrorState";

describe("ErrorState", () => {
	it("anuncia a mensagem e chama onRetry ao tentar novamente", async () => {
		const onRetry = vi.fn();
		const user = userEvent.setup();
		render(
			<ErrorState message="Erro interno do servidor." onRetry={onRetry} />,
		);

		expect(screen.getByRole("alert")).toHaveTextContent(
			"Erro interno do servidor.",
		);
		await user.click(screen.getByRole("button", { name: "Tentar novamente" }));

		expect(onRetry).toHaveBeenCalledTimes(1);
	});
});
