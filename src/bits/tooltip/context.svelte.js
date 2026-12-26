import { getContext, setContext } from 'svelte';

const TOOLTIP_CTX = Symbol('bits-tooltip');

/** @param {Record<string, unknown>} ctx */
export function setTooltipContext(ctx) {
	setContext(TOOLTIP_CTX, ctx);
}

export function getTooltipContext() {
	const ctx = getContext(TOOLTIP_CTX);
	if (!ctx) throw new Error('Tooltip compound parts must be used inside Tooltip.Root');
	return ctx;
}