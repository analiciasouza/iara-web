// O jsdom não implementa matchMedia. Este stub simula só a media query de
// esquema de cor, que é a única que o painel consulta.
type Listener = (event: MediaQueryListEvent) => void;

let prefersDark = false;
const listeners = new Set<Listener>();

function createMediaQueryList(query: string): MediaQueryList {
	return {
		media: query,
		get matches() {
			return query.includes("dark") ? prefersDark : !prefersDark;
		},
		onchange: null,
		addEventListener: (_type: string, listener: Listener) => {
			listeners.add(listener);
		},
		removeEventListener: (_type: string, listener: Listener) => {
			listeners.delete(listener);
		},
		addListener: (listener: Listener) => listeners.add(listener),
		removeListener: (listener: Listener) => listeners.delete(listener),
		dispatchEvent: () => true,
	} as MediaQueryList;
}

export function installMatchMedia() {
	window.matchMedia = createMediaQueryList;
}

export function resetMatchMedia() {
	prefersDark = false;
	listeners.clear();
}

export function setSystemPrefersDark(value: boolean) {
	prefersDark = value;
	for (const listener of listeners) {
		listener({ matches: value } as MediaQueryListEvent);
	}
}

export function matchMediaListenerCount() {
	return listeners.size;
}
