import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";

// Adaptado do `table` do shadcn/ui para a tabela do design: cabeçalho em faixa
// reta `primary-strong` e linhas brancas com divisória.

function Table({ className, ...props }: ComponentProps<"table">) {
	return (
		// Rolagem própria: em tela estreita a tabela rola, a página não.
		<div data-slot="table-container" className="w-full overflow-x-auto">
			<table
				data-slot="table"
				className={cn("w-full text-left text-base", className)}
				{...props}
			/>
		</div>
	);
}

function TableHeader({ className, ...props }: ComponentProps<"thead">) {
	return (
		<thead
			data-slot="table-header"
			className={cn(
				"bg-primary-strong text-primary-strong-foreground",
				className,
			)}
			{...props}
		/>
	);
}

function TableBody({ className, ...props }: ComponentProps<"tbody">) {
	return <tbody data-slot="table-body" className={className} {...props} />;
}

function TableRow({ className, ...props }: ComponentProps<"tr">) {
	return (
		<tr
			data-slot="table-row"
			className={cn("border-b border-border", className)}
			{...props}
		/>
	);
}

function TableHead({ className, ...props }: ComponentProps<"th">) {
	return (
		<th
			scope="col"
			data-slot="table-head"
			className={cn("h-19 px-8 font-medium whitespace-nowrap", className)}
			{...props}
		/>
	);
}

function TableCell({ className, ...props }: ComponentProps<"td">) {
	return (
		<td
			data-slot="table-cell"
			className={cn("h-14.5 px-8 text-foreground", className)}
			{...props}
		/>
	);
}

export { Table, TableBody, TableCell, TableHead, TableHeader, TableRow };
