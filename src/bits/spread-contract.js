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

/**
 * @typedef {object} TooltipSpreadCtx
 * @property {boolean} open
 * @property {() => void} scheduleOpen
 * @property {() => void} close
 */

/** @param {OpenableSpreadCtx} ctx @param {Record<string, unknown>} [extra] */
export function buildPopoverTriggerSpread(ctx, extra = {}) {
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

/** @param {TooltipSpreadCtx} ctx @param {Record<string, unknown>} [extra] */
export function buildTooltipTriggerSpread(ctx, extra = {}) {
	return mergeProps(
		{
			'aria-describedby': ctx.open ? 'tooltip' : undefined,
			onpointerenter: () => ctx.scheduleOpen(),
			onpointerleave: () => ctx.close(),
			onfocus: () => ctx.scheduleOpen(),
			onblur: () => ctx.close(),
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

export function mockTooltipCtx(overrides = {}) {
	return {
		open: false,
		scheduleOpen() {},
		close() {},
		...overrides,
	};
}

/** Registered spreads exercised by bits-spread-contract.test.mjs */
export const TRIGGER_SPREAD_BUILDERS = [
	{ id: 'popover-trigger', element: 'button', build: () => buildPopoverTriggerSpread(mockOpenableCtx()) },
	{ id: 'collapsible-trigger', element: 'button', build: () => buildCollapsibleTriggerSpread(mockOpenableCtx()) },
	{ id: 'tooltip-trigger', element: 'button', build: () => buildTooltipTriggerSpread(mockTooltipCtx()) },
];