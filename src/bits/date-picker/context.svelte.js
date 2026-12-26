import { getContext, setContext } from 'svelte';

const DATE_PICKER_CTX = Symbol('bits-date-picker');

/** @param {Record<string, unknown>} ctx */
export function setDatePickerContext(ctx) {
	setContext(DATE_PICKER_CTX, ctx);
}

export function getDatePickerContext() {
	const ctx = getContext(DATE_PICKER_CTX);
	if (!ctx) throw new Error('DatePicker compound parts must be used inside DatePicker.Root');
	return ctx;
}