import { getContext, setContext } from 'svelte';

const POPOVER_CTX = Symbol('bits-popover');

/** @param {Record<string, unknown>} ctx */
export function setPopoverContext(ctx) {
	setContext(POPOVER_CTX, ctx);
}

export function getPopoverContext() {
	const ctx = getContext(POPOVER_CTX);
	if (!ctx) throw new Error('Popover compound parts must be used inside Popover.Root');
	return ctx;
}