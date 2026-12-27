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

const composed = new WeakMap(); // first callback -> next callback -> … -> { attach }

/**
 * Chain Svelte {@attach} callbacks (each `(node) => void | (() => void)`). The same
 * callbacks give the same function: Svelte detaches and attaches again for a new one,
 * and a snippet that makes one each time would, for example, close its own tooltip.
 * @param {...((node: unknown) => void | (() => void))} attachFns
 */
export function composeAttach(...attachFns) {
	const fns = attachFns.filter(Boolean);
	let level = composed;
	for (const fn of fns) {
		if (!level.has(fn)) level.set(fn, new WeakMap());
		level = level.get(fn);
	}
	level.attach ??= (node) => {
		const cleanups = fns.map((fn) => fn(node)).filter((off) => typeof off === 'function');
		return () => {
			for (const off of cleanups) off();
		};
	};
	return level.attach;
}

/**
 * Props that bring an attachment along, under a key from `createAttachmentKey()`.
 * Not `{ ...props, [key]: fn }` or `Object.assign`: Qt's engine drops symbols from both.
 */
export function withAttachment(props, key, fn) {
	const out = { ...props };
	if (fn) out[key] = fn;
	return out;
}
