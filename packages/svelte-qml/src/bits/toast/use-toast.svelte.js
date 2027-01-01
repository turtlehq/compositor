import { getToastContext } from './context.svelte.js';

/** Call from a component under `Toast.Provider`. */
export function useToast() {
	const ctx = getToastContext();
	return {
		publish: (payload) => ctx.publish(payload),
		dismiss: (id) => ctx.dismiss(id)
	};
}