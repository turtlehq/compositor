// State-preserving hot reload store (Phase 2 §6.2).
// Survives QML Loader revision swaps (via Window.hotState) and Web reloads.

let store: Record<string, unknown> = {};

export function initHotState(hostStore?: Record<string, unknown>) {
	store = hostStore ?? {};
}

export function getHotStore(): Record<string, unknown> {
	return store;
}

export function hotState<T>(key: string, initial: T) {
	let value = $state<T>(key in store ? (store[key] as T) : initial);
	return {
		get value(): T {
			return value;
		},
		set value(next: T) {
			value = next;
			store[key] = next;
		}
	};
}
