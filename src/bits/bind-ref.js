/**
 * bits-ui bind:ref — renderer element nodes (not HTMLElement / QQuickItem).
 * @see docs/issues/sqml-parity-bits-ref/summary.md
 */

/** @param {() => unknown} get @param {(node: unknown) => void} set @param {unknown} node */
export function setRef(get, set, node) {
	set(node);
}

/** @param {() => unknown} get @param {(node: null) => void} set @param {unknown} node */
export function clearRef(get, set, node) {
	if (get() === node) set(null);
}

/** @param {() => unknown} get @param {(node: unknown) => void} set */
export function bindRefAttach(get, set) {
	return (node) => {
		setRef(get, set, node);
		return () => clearRef(get, set, node);
	};
}

/**
 * Chain Svelte {@attach} callbacks (each `(node) => void | (() => void)`).
 * @param {...((node: unknown) => void | (() => void))} attachFns
 */
export function composeAttach(...attachFns) {
	return (node) => {
		const cleanups = [];
		for (const fn of attachFns) {
			if (!fn) continue;
			const off = fn(node);
			if (typeof off === 'function') cleanups.push(off);
		}
		return () => {
			for (const off of cleanups) off();
		};
	};
}