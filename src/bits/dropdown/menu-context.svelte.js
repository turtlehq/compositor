import { getContext, setContext } from 'svelte';

const MENU_CTX = Symbol('bits-dropdown-menu');

/** @param {Record<string, unknown>} ctx */
export function setMenuContext(ctx) {
	setContext(MENU_CTX, ctx);
}

export function getMenuContext() {
	const ctx = getContext(MENU_CTX);
	if (!ctx) throw new Error('DropdownMenu.Item must be used inside DropdownMenu.Content');
	return ctx;
}