import { getContext, setContext } from 'svelte';

const DROPDOWN_CTX = Symbol('bits-dropdown');

/** @param {Record<string, unknown>} ctx */
export function setDropdownContext(ctx) {
	setContext(DROPDOWN_CTX, ctx);
}

export function getDropdownContext() {
	const ctx = getContext(DROPDOWN_CTX);
	if (!ctx) throw new Error('DropdownMenu compound parts must be used inside DropdownMenu.Root');
	return ctx;
}