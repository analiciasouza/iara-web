import { refreshSession, waitForPendingRefresh } from "#/auth/refresh";
import { getAccessToken } from "#/auth/storage";
import { toApiError } from "./errors";
import type { paths } from "./types.gen";

// ---------------------------------------------------------------------------
// Tipos derivados de types.gen.ts: caminho, parâmetros, corpo e resposta de
// cada chamada vêm do schema OpenAPI, nunca de interface escrita à mão.
// ---------------------------------------------------------------------------

type HttpMethod = "get" | "post" | "put" | "patch" | "delete";

export type ApiPath = keyof paths;

type PathsWith<M extends HttpMethod> = {
	[P in ApiPath]: [NonNullable<paths[P][M]>] extends [never] ? never : P;
}[ApiPath];

type Operation<P extends ApiPath, M extends HttpMethod> = NonNullable<
	paths[P][M]
>;

type IsEqual<X, Y> =
	(<T>() => T extends X ? 1 : 2) extends <T>() => T extends Y ? 1 : 2
		? true
		: false;

// O openapi-typescript repete campos `readOnly` (ex.: `access`) no corpo de
// entrada; só os graváveis entram no que o cliente envia.
type WritableKeys<T> = {
	[K in keyof T]-?: IsEqual<
		{ [Q in K]: T[K] },
		{ -readonly [Q in K]: T[K] }
	> extends true
		? K
		: never;
}[keyof T];

type Writable<T> = Pick<T, WritableKeys<T>>;

type JsonBody<Op> = Op extends { requestBody?: infer RB }
	? NonNullable<RB> extends { content: { "application/json": infer B } }
		? Writable<B>
		: never
	: never;

type JsonContent<R> = R extends { content: { "application/json": infer B } }
	? B
	: undefined;

type SuccessStatus = 200 | 201 | 202 | 204;

export type ApiResponse<Op> = Op extends { responses: infer R }
	? JsonContent<R[Extract<keyof R, SuccessStatus>]>
	: never;

type PathParams<Op> = Op extends { parameters: { path: infer P } }
	? { params: P }
	: { params?: never };

type QueryParams<Op> = Op extends { parameters: { query?: infer Q } }
	? Q
	: never;

export type RequestOptions<Op> = PathParams<Op> & {
	query?: QueryParams<Op>;
	/** `FormData` sai como `multipart/form-data` (upload de mídia). */
	/**
	 * Função é avaliada a cada envio — inclusive no reenvio após refresh —
	 * para corpos que dependem do estado atual da sessão (ex.: logout).
	 */
	body?: JsonBody<Op> | FormData | (() => JsonBody<Op>);
	signal?: AbortSignal;
	/** `false` só para os endpoints públicos de token: sem Bearer e sem refresh. */
	auth?: boolean;
};

// Opções viram obrigatórias quando o caminho tem parâmetro (ex.: `{id}`).
type OptionsArg<Op> =
	Partial<RequestOptions<Op>> extends RequestOptions<Op>
		? [options?: RequestOptions<Op>]
		: [options: RequestOptions<Op>];

// ---------------------------------------------------------------------------
// Execução
// ---------------------------------------------------------------------------

type RawOptions = {
	params?: object;
	query?: object;
	body?: unknown;
	signal?: AbortSignal;
	auth?: boolean;
	/** Tipo aceito no sucesso; o erro continua vindo no envelope JSON. */
	accept?: string;
};

function apiBaseUrl(): string {
	const baseUrl = import.meta.env.VITE_API_BASE_URL;
	if (!baseUrl) {
		throw new Error(
			"VITE_API_BASE_URL não está definida — copie .env.example para .env.",
		);
	}
	return baseUrl.replace(/\/+$/, "");
}

function buildUrl(path: string, params?: object, query?: object): string {
	const resolvedPath = path.replace(/\{(\w+)\}/g, (_match, name: string) => {
		const value: unknown = params?.[name as keyof typeof params];
		if (value === undefined || value === null) {
			throw new Error(`Parâmetro de rota ausente: ${name}`);
		}
		return encodeURIComponent(String(value));
	});

	const search = new URLSearchParams();
	for (const [key, value] of Object.entries(query ?? {})) {
		const values: unknown[] = Array.isArray(value) ? value : [value];
		for (const item of values) {
			if (item !== undefined && item !== null) {
				search.append(key, String(item));
			}
		}
	}

	const queryString = search.toString();
	return `${apiBaseUrl()}${resolvedPath}${queryString ? `?${queryString}` : ""}`;
}

function send(
	method: string,
	url: string,
	options: RawOptions,
	accessToken: string | null,
): Promise<Response> {
	const headers = new Headers({
		Accept: options.accept
			? `${options.accept}, application/json`
			: "application/json",
	});
	if (accessToken) {
		headers.set("Authorization", `Bearer ${accessToken}`);
	}

	const payload: unknown =
		typeof options.body === "function" ? options.body() : options.body;
	let body: BodyInit | undefined;
	if (payload instanceof FormData) {
		// Sem Content-Type: o browser define o multipart com o boundary certo.
		body = payload;
	} else if (payload !== undefined) {
		headers.set("Content-Type", "application/json");
		body = JSON.stringify(payload);
	}

	return fetch(url, { method, headers, body, signal: options.signal });
}

async function readJson(response: Response): Promise<unknown> {
	const text = await response.text();
	if (!text) {
		return undefined;
	}
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
}

async function sendWithRefresh(
	method: string,
	path: string,
	options: RawOptions,
): Promise<Response> {
	const url = buildUrl(path, options.params, options.query);
	const useAuth = options.auth ?? true;

	if (useAuth) {
		// Chamada nova não sai com um access que está sendo trocado.
		await waitForPendingRefresh();
	}
	const accessToken = useAuth ? getAccessToken() : null;
	let response = await send(method, url, options, accessToken);

	if (response.status === 401 && useAuth) {
		// Se outro chamador já trocou o par enquanto esta chamada estava em voo,
		// basta reenviar com o access novo — sem um segundo refresh.
		const currentToken = getAccessToken();
		const freshToken =
			currentToken && currentToken !== accessToken
				? currentToken
				: await refreshSession(requestTokenRefresh);
		if (freshToken) {
			response = await send(method, url, options, freshToken);
		}
	}

	if (!response.ok) {
		throw toApiError(response.status, await readJson(response));
	}
	return response;
}

async function request(
	method: string,
	path: string,
	options: RawOptions = {},
): Promise<unknown> {
	return readJson(await sendWithRefresh(method, path, options));
}

export type DownloadedFile = { blob: Blob; filename: string | undefined };

function filenameFrom(response: Response): string | undefined {
	const disposition = response.headers.get("Content-Disposition") ?? "";
	return /filename="([^"]+)"/.exec(disposition)?.[1];
}

async function requestTokenRefresh(refreshToken: string) {
	const pair = await apiClient.post("/api/v1/auth/token/refresh/", {
		body: { refresh: refreshToken },
		auth: false,
	});
	return { access: pair.access, refresh: pair.refresh };
}

function bindMethod<M extends HttpMethod>(method: M) {
	return <P extends PathsWith<M>>(
		path: P,
		...[options]: OptionsArg<Operation<P, M>>
	) =>
		request(method.toUpperCase(), path, options) as Promise<
			ApiResponse<Operation<P, M>>
		>;
}

/**
 * Único ponto de saída HTTP do painel: base por `VITE_API_BASE_URL`, Bearer,
 * fila de refresh em 401 e tradução do envelope de erro em `ApiError`.
 */
export const apiClient = {
	get: bindMethod("get"),
	post: bindMethod("post"),
	put: bindMethod("put"),
	patch: bindMethod("patch"),
	delete: bindMethod("delete"),
	/** `GET` de arquivo (ex.: CSV), com o mesmo Bearer, refresh e tradução de erro. */
	download: async <P extends PathsWith<"get">>(
		path: P,
		accept: string,
		...[options]: OptionsArg<Operation<P, "get">>
	): Promise<DownloadedFile> => {
		const response = await sendWithRefresh("GET", path, {
			...options,
			accept,
		});
		return { blob: await response.blob(), filename: filenameFrom(response) };
	},
};
