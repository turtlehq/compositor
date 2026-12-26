import { getContext, setContext } from 'svelte';

const DIALOG_CTX = Symbol('bits-dialog');

import { Presence } from '../behaviors/presence.svelte.js';

/** @typedef {{ open: boolean, dataState: 'open' | 'closed', presence: Presence, setOpen(next: boolean): void }} DialogContext */

/** @param {DialogContext} ctx */
export function setDialogContext(ctx) {
	setContext(DIALOG_CTX, ctx);
}

/** @returns {DialogContext} */
export function getDialogContext() {
	const ctx = getContext(DIALOG_CTX);
	if (!ctx) throw new Error('Dialog compound parts must be used inside Dialog.Root');
	return ctx;
}