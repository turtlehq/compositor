// Qt's engine (V4, checked in 6.12.1) gets two things wrong with a Proxy, and
// every Svelte $state object is one. The build uses this in place of `Proxy`.
//
// 1. If getOwnPropertyDescriptor reports a key the target lacks, V4 throws.
//    That is allowed, and is how $state holds added keys, so Object.keys,
//    JSON.stringify, for-in and hasOwnProperty all failed after adding one.
//    Here V4 gets a stand-in target, which is given each key before it checks.
// 2. Some array functions use the Proxy's own empty storage instead of asking
//    it: push stored undefined and indexOf found nothing, without an error.
//
// Not fixable from here: `a.length = n`, on a line that ran for a plain array
// before, does nothing to a Proxy. And fn.apply(null, a) passes nothing useful:
// spread the array instead.

const NativeProxy = Proxy;
const hasOwn = Object.prototype.hasOwnProperty;
const arrayPrototype = Array.prototype;

const fixed = {
	push(...items) {
		let n = this.length;
		for (const item of items) this[n++] = item;
		this.length = n;
		return n;
	},
	shift() {
		const n = this.length;
		if (n === 0) {
			this.length = 0;
			return undefined;
		}
		const first = this[0];
		for (let i = 1; i < n; i++) move(this, i, i - 1);
		delete this[n - 1];
		this.length = n - 1;
		return first;
	},
	unshift(...items) {
		const n = this.length;
		if (items.length) {
			for (let i = n - 1; i >= 0; i--) move(this, i, i + items.length);
			for (let i = 0; i < items.length; i++) this[i] = items[i];
		}
		this.length = n + items.length;
		return n + items.length;
	},
	indexOf(item, from = 0) {
		const n = this.length;
		const start = Math.trunc(from) || 0;
		for (let i = start < 0 ? Math.max(0, n + start) : start; i < n; i++) {
			if (this[i] === item && i in this) return i;
		}
		return -1;
	}
};

function move(array, from, to) {
	if (from in array) array[to] = array[from];
	else delete array[to];
}

// JSON.stringify writes a Proxy of an array as an object, unless it has this.
function toJSON() {
	const out = [];
	for (let i = 0; i < this.length; i++) out[i] = this[i];
	return out;
}

const TRAPS = ['set', 'has', 'deleteProperty', 'defineProperty', 'ownKeys'];

function QtProxy(target, handler) {
	if (typeof target !== 'object' || target === null) return new NativeProxy(target, handler);

	const isArray = Array.isArray(target);
	const prototype = Object.getPrototypeOf(target);
	const standIn = isArray ? [] : Object.create(prototype);
	if (isArray && prototype !== arrayPrototype) Object.setPrototypeOf(standIn, prototype);

	const traps = {
		get(_, key, receiver) {
			const value = handler.get ? handler.get(target, key, receiver) : Reflect.get(target, key, receiver);
			if (isArray && typeof key === 'string') {
				if (value === undefined) return key === 'toJSON' ? toJSON : value;
				if (hasOwn.call(fixed, key) && value === arrayPrototype[key]) return fixed[key];
			}
			return value;
		},
		getOwnPropertyDescriptor(_, key) {
			const descriptor = handler.getOwnPropertyDescriptor
				? handler.getOwnPropertyDescriptor(target, key)
				: Reflect.getOwnPropertyDescriptor(target, key);
			if (descriptor && !hasOwn.call(standIn, key)) Object.defineProperty(standIn, key, descriptor);
			return descriptor;
		}
	};
	for (const trap of TRAPS) {
		traps[trap] = handler[trap]
			? (_, ...args) => handler[trap](target, ...args)
			: (_, ...args) => Reflect[trap](target, ...args);
	}
	if (handler.setPrototypeOf) traps.setPrototypeOf = (_, value) => handler.setPrototypeOf(target, value);

	return new NativeProxy(standIn, traps);
}

export { QtProxy as Proxy };
