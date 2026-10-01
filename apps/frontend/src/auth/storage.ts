// Par de tokens em localStorage — trade-off assumido em architecture-web.md
// §12.3 (mitigação: access curto e nada de dangerouslySetInnerHTML).
const ACCESS_KEY = "professores-ia:access";
const REFRESH_KEY = "professores-ia:refresh";

export type TokenPair = { access: string; refresh: string };

type Listener = () => void;

const listeners = new Set<Listener>();

function notify() {
	for (const listener of listeners) {
		listener();
	}
}

// O shell do modo SPA é pré-renderizado no build, onde não existe window.
function getStorage(): Storage | null {
	return typeof window === "undefined" ? null : window.localStorage;
}

export function getAccessToken(): string | null {
	return getStorage()?.getItem(ACCESS_KEY) ?? null;
}

export function getRefreshToken(): string | null {
	return getStorage()?.getItem(REFRESH_KEY) ?? null;
}

export function hasSession(): boolean {
	return getAccessToken() !== null;
}

export function setTokens({ access, refresh }: TokenPair) {
	const storage = getStorage();
	storage?.setItem(ACCESS_KEY, access);
	storage?.setItem(REFRESH_KEY, refresh);
	notify();
}

export function clearTokens() {
	const storage = getStorage();
	storage?.removeItem(ACCESS_KEY);
	storage?.removeItem(REFRESH_KEY);
	notify();
}

function onStorageEvent(event: StorageEvent) {
	// `key === null` é o `localStorage.clear()` feito em outra aba.
	if (event.key === null || event.key === ACCESS_KEY) {
		notify();
	}
}

/**
 * Avisa a cada mudança da sessão — nesta aba ou em outra (evento `storage`),
 * para que sair numa aba encerre a sessão nas demais.
 */
export function subscribe(listener: Listener): () => void {
	if (listeners.size === 0) {
		window.addEventListener("storage", onStorageEvent);
	}
	listeners.add(listener);

	return () => {
		listeners.delete(listener);
		if (listeners.size === 0) {
			window.removeEventListener("storage", onStorageEvent);
		}
	};
}
