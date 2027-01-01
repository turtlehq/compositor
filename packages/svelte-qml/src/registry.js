// Pluggable element registry (ADR-0001 §3).
//
// Layer 0 primitives (<box>, <text>, <button>, …) are hardcoded in each
// renderer. Layer 1+ elements (<prose>, <surface>, <flow-edge>, <scene-3d>)
// register here and both renderers dispatch to them automatically.
//
//   import { registerElement } from './registry.js';
//   registerElement('prose', {
//     qml: (parent) => Qt.createQmlObject('import Prose 1.0\nProseEditor {}', parent),
//     web: () => document.createElement('div'),
//   });

const registry = new Map();

/**
 * Register a custom element tag with backend-specific factory functions.
 *
 * @param {string} tag  — kebab-case tag name (e.g. 'prose', 'surface')
 * @param {{ qml?: (parent: any) => any, web?: () => HTMLElement }} adapters
 */
export function registerElement(tag, adapters) {
	if (registry.has(tag)) {
		throw new Error(`svelte-qml: element '${tag}' is already registered`);
	}
	registry.set(tag, adapters);
}

/**
 * Look up a registered adapter for a tag + backend.
 *
 * @param {string} tag
 * @param {'qml' | 'web'} backend
 * @returns {Function | null}
 */
export function getAdapter(tag, backend) {
	return registry.get(tag)?.[backend] ?? null;
}

/**
 * Check whether a tag has been registered (for either backend).
 *
 * @param {string} tag
 * @returns {boolean}
 */
export function hasElement(tag) {
	return registry.has(tag);
}
