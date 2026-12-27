/**
 * Canonical bits-ui trigger spread shapes for QML spread-parity tests.
 * Trigger.svelte files import these builders so keys stay in sync.
 *
 * @see docs/testing.md — register new spreads in TRIGGER_SPREAD_BUILDERS
 * @see docs/adr/0002-spread-attribute-integrity.md
 */
import { mergeProps } from './merge-props.js';

/**
 * @typedef {object} OpenableSpreadCtx
 * @property {boolean} open
 * @property {'open' | 'closed'} dataState
 * @property {() => void} toggleOpen
 */

/** @param {OpenableSpreadCtx} ctx @param {Record<string, unknown>} [extra] */
export function buildDatePickerTriggerSpread(ctx, extra = {}) {
	return mergeProps(
		{
			type: 'button',
			'aria-haspopup': 'dialog',
			'aria-expanded': ctx.open,
			'data-state': ctx.dataState,
			onclick: () => ctx.toggleOpen(),
		},
		extra,
	);
}

/** @param {OpenableSpreadCtx & { disabled?: boolean }} ctx @param {Record<string, unknown>} [extra] */
export function buildCollapsibleTriggerSpread(ctx, extra = {}) {
	return mergeProps(
		{
			type: 'button',
			'aria-expanded': ctx.open,
			'data-state': ctx.dataState,
			disabled: Boolean(ctx.disabled),
			onclick: () => ctx.toggleOpen(),
		},
		extra,
	);
}

export function mockOpenableCtx(overrides = {}) {
	return {
		open: false,
		dataState: 'closed',
		toggleOpen() {},
		...overrides,
	};
}

/** @param {Record<string, unknown>} [extra] */
export function buildPaginationPageSpread(extra = {}) {
	return mergeProps(
		{
			type: 'button',
			'data-pagination-page': '',
			'data-value': 1,
			onclick: () => {},
		},
		extra,
	);
}

/** @param {Record<string, unknown>} [extra] */
export function buildToolbarButtonSpread(extra = {}) {
	return mergeProps(
		{
			type: 'button',
			'data-toolbar-button': '',
			'data-toolbar-item': '',
		},
		extra,
	);
}

/** Registered spreads exercised by bits-spread-contract.test.mjs */
export const TRIGGER_SPREAD_BUILDERS = [
	{ id: 'date-picker-trigger', element: 'button', build: () => buildDatePickerTriggerSpread(mockOpenableCtx()) },
	{ id: 'collapsible-trigger', element: 'button', build: () => buildCollapsibleTriggerSpread(mockOpenableCtx()) },
	{ id: 'pagination-page', element: 'button', build: () => buildPaginationPageSpread() },
	{ id: 'toolbar-button', element: 'button', build: () => buildToolbarButtonSpread() },
];