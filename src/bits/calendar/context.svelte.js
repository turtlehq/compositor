import { getContext, setContext } from 'svelte';

const CALENDAR_CTX = Symbol('bits-calendar');

/**
 * @typedef {import('./date-math.js').PlainDate} PlainDate
 * @typedef {{
 *   value: PlainDate | null,
 *   setValue(next: PlainDate | null): void,
 *   placeholder: PlainDate,
 *   setPlaceholder(next: PlainDate): void,
 *   weekStartsOn: number,
 *   isDateUnavailable?: (date: PlainDate) => boolean,
 *   registerCellFocus(date: PlainDate, getNode: () => HTMLElement | null): () => void,
 *   handleCellKeyDown(ev: KeyboardEvent, date: PlainDate): void,
 *   isCellFocused(date: PlainDate): boolean,
 * }} CalendarContext
 */

/** @param {CalendarContext} ctx */
export function setCalendarContext(ctx) {
	setContext(CALENDAR_CTX, ctx);
}

/** @returns {CalendarContext} */
export function getCalendarContext() {
	const ctx = getContext(CALENDAR_CTX);
	if (!ctx) throw new Error('Calendar compound parts must be used inside Calendar.Root');
	return ctx;
}