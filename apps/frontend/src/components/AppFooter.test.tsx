import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AppFooter from "./AppFooter";

afterEach(() => {
	vi.useRealTimers();
});

describe("AppFooter", () => {
	it("calcula o ano do copyright em vez de fixá-lo", () => {
		vi.useFakeTimers({ now: new Date("2031-03-10T12:00:00") });

		render(<AppFooter />);

		expect(screen.getByRole("contentinfo")).toHaveTextContent(
			"© 2031 IARA. Todos os direitos reservados.",
		);
	});
});
