import { getContext, setContext } from 'svelte';

const COLLAPSIBLE_CTX = Symbol('bits-collapsible');

export const setCollapsibleContext = (ctx) => setContext(COLLAPSIBLE_CTX, ctx);

export function getCollapsibleContext() {
	const ctx = getContext(COLLAPSIBLE_CTX);
	if (!ctx) throw new Error('Collapsible parts must be used inside Collapsible.Root');
	return ctx;
}
