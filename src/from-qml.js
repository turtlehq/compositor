// Reactive bridge: QML singleton property → Svelte store.
//
// Returns an object with `.subscribe(fn)` matching Svelte's store contract,
// so components can use `$volume` syntax for auto-subscription + auto-cleanup:
//
//   import { fromQml } from './from-qml.js';
//   const volume = fromQml(Audio, 'volume');
//   // in template: {$volume}
//   // signal disconnects automatically when the component unmounts.
//
// The convention is that a QML property `foo` has a signal `fooChanged`.

/**
 * Create a Svelte-compatible readable store from a QML object property.
 *
 * @param {any} obj   — a QML object (singleton, attached property, etc.)
 * @param {string} prop — the property name to track
 * @returns {{ subscribe: (fn: (value: any) => void) => (() => void) }}
 */
export function fromQml(obj, prop) {
	if (obj == null) {
		throw new Error('svelte-qml: fromQml() received a null/undefined object');
	}

	const signalName = prop + 'Changed';
	const signal = obj[signalName];

	if (typeof signal?.connect !== 'function') {
		throw new Error(
			`svelte-qml: fromQml() — '${signalName}' is not a connectable signal on the given object`
		);
	}

	return {
		subscribe(fn) {
			// Deliver the current value immediately.
			fn(obj[prop]);

			// Subscribe to future changes.
			const handler = () => fn(obj[prop]);
			signal.connect(handler);

			// Return unsubscribe function (Svelte calls this on component destroy).
			return () => signal.disconnect(handler);
		}
	};
}
