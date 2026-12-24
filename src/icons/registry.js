// Icon pack registry.
//
// Each pack is a resolver function: (name) => string | string[] | null
// where the return value is one or more SVG path `d` strings.
//
// Lucide is auto-registered as the default pack on import.

import { LUCIDE } from './lucide.js';

const packs = new Map();

/**
 * Register an icon pack.
 *
 * @param {string} name  — pack identifier (e.g. 'lucide', 'phosphor', 'turtle')
 * @param {(name: string) => string | string[] | null} resolver
 */
export function registerIconPack(name, resolver) {
	packs.set(name, resolver);
}

/**
 * Resolve an icon name to its SVG path data.
 *
 * @param {string} name  — icon name (e.g. 'search', 'chevron-right')
 * @param {string} [pack='lucide'] — which icon pack to look up
 * @returns {string | string[] | null}
 */
export function resolveIcon(name, pack = 'lucide') {
	const resolver = packs.get(pack);
	if (!resolver) return null;
	return resolver(name);
}

// Auto-register the built-in Lucide pack.
registerIconPack('lucide', (name) => LUCIDE[name] ?? null);
