import { getContext, setContext } from 'svelte';

const TOAST_CTX = Symbol('bits-toast');

/** @typedef {{ id: string, open: boolean, title?: string, description?: string, duration?: number, variant?: string }} ToastRecord */

/** @param {Record<string, unknown>} ctx */
export function setToastContext(ctx) {
	setContext(TOAST_CTX, ctx);
}

export function getToastContext() {
	const ctx = getContext(TOAST_CTX);
	if (!ctx) throw new Error('Toast compound parts must be used inside Toast.Provider');
	return ctx;
}