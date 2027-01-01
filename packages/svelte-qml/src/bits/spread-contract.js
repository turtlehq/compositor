/**
 * Canonical bits-ui trigger spread shapes for QML spread-parity tests.
 * Trigger.svelte files import these builders so keys stay in sync.
 *
 * @see docs/testing.md — register new spreads in TRIGGER_SPREAD_BUILDERS
 * @see docs/adr/0002-spread-attribute-integrity.md
 */
import { mergeProps } from './merge-props.js';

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
	{ id: 'pagination-page', element: 'button', build: () => buildPaginationPageSpread() },
	{ id: 'toolbar-button', element: 'button', build: () => buildToolbarButtonSpread() },
];