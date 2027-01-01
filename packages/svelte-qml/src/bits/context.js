import { getContext, hasContext, setContext } from 'svelte';

/**
 * How a component's parts find each other.
 * @param {string} name for the error, such as `Tabs`
 */
export function createContext(name) {
	const key = Symbol(`bits-${name}`);
	return {
		set: (ctx) => setContext(key, ctx),
		get() {
			if (!hasContext(key)) throw new Error(`${name} parts must be used inside ${name}.Root`);
			return getContext(key);
		},
		/** Null outside one. */
		find: () => (hasContext(key) ? getContext(key) : null)
	};
}

let ids = 0;
/** An id for `aria-labelledby` and the like, different for every call. */
export const uniqueId = (name) => `bits-${name}-${++ids}`;

/** For attributes that count by being there, such as `data-disabled`. */
export const flag = (on) => (on ? '' : undefined);
