// Pure-TS, QV4-safe (ES2020) pointer drop decision logic (ADR-0010, ADR-0012).
// Renderers measure their own tabs and pass stage-local rectangles in.

import {
	canSplitRect,
	hitTestLayout,
	type PaneRect,
	type Rect,
	type ToolbarHeightOption,
	type ToolbarSide
} from './rectSolver.ts';
import type { DropSide, Id, TabGroupConfig } from './types.ts';

/** Stage-local rectangles for one pane's tab strip and individual tabs. */
export interface TabStripMeasurement {
	stripRect: Rect;
	tabRects: readonly Rect[];
}

export interface DropHoverInput {
	panes: PaneRect[];
	/** Pointer coordinates in stage-local pixels. */
	point: { x: number; y: number };
	sourceTabGroup: TabGroupConfig;
	dragMode: 'tab' | 'group';
	dragTabCount: number;
	panePadding: number;
	borderWidth?: number;
	tabBarHeight: number;
	gap: number;
	minPaneW: number;
	minPaneH: number;
	canDropSide: (tabGroup: TabGroupConfig, side: DropSide) => boolean;
	measureTabStrip?: (pane: PaneRect) => TabStripMeasurement | null;
	/** Per-pane toolbar height (or 0 / omitted for none); chrome is never a drop target. */
	toolbarHeight?: ToolbarHeightOption;
	toolbarSide?: ToolbarSide;
}

export interface DropHoverResult {
	pane: PaneRect;
	kind: 'tabbar' | 'edge' | 'center';
	tabIndex?: number;
	side?: DropSide;
	ghostRect: Rect;
	blocked: boolean;
}

/**
 * Pure tab-strip insertion slot calculation in stage-local coordinates.
 */
export function computeTabInsertSlot(
	pointX: number,
	stripRect: Rect,
	tabRects: readonly Rect[],
	fallbackSlotX: number
): { tabIndex: number; ghostRect: Rect } {
	let tabIndex = tabRects.length;
	let slotX = fallbackSlotX;

	if (tabRects.length > 0) {
		for (let i = 0; i < tabRects.length; i++) {
			const tr = tabRects[i]!;
			if (pointX < tr.x + tr.w * 0.5) {
				tabIndex = i;
				slotX = tr.x - 2;
				break;
			}
		}
		if (tabIndex === tabRects.length) {
			const lastR = tabRects[tabRects.length - 1]!;
			slotX = lastR.x + lastR.w + 1;
		}
	}

	const clampedX = Math.max(stripRect.x, Math.min(stripRect.x + stripRect.w - 3, slotX));
	return {
		tabIndex,
		ghostRect: {
			x: clampedX,
			y: stripRect.y,
			w: 3,
			h: Math.max(16, stripRect.h)
		}
	};
}

/**
 * Pure drop-target resolution over solved leaf panes.
 * Returns null when the pointer misses all panes, targets a locked pane,
 * or represents a no-op self-drop.
 */
export function computeDropHover(input: DropHoverInput): DropHoverResult | null {
	const borderWidth = input.borderWidth !== undefined ? input.borderWidth : 1;
	const hit = hitTestLayout(input.panes, input.point, {
		panePadding: input.panePadding,
		borderWidth,
		tabBarHeight: input.tabBarHeight,
		toolbarHeight: input.toolbarHeight,
		toolbarSide: input.toolbarSide
	});
	if (!hit) return null;

	const pane = hit.pane;
	if (pane.config.locked) return null;
	if (hit.kind === 'toolbar') return null;

	if (hit.kind === 'tabbar') {
		const measurement = input.measureTabStrip ? input.measureTabStrip(pane) : null;
		if (!measurement) return null;
		const fallbackSlotX = pane.x + borderWidth + input.panePadding;
		const slot = computeTabInsertSlot(
			input.point.x,
			measurement.stripRect,
			measurement.tabRects,
			fallbackSlotX
		);
		return {
			pane,
			kind: 'tabbar',
			tabIndex: slot.tabIndex,
			ghostRect: slot.ghostRect,
			blocked: false
		};
	}

	if (hit.kind === 'edge') {
		const side = hit.side;
		// Do not split a single-tab pane (or whole-group drag) onto itself.
		if (
			pane.config === input.sourceTabGroup &&
			(input.dragMode === 'group' || input.sourceTabGroup.tabs.length <= input.dragTabCount)
		) {
			return null;
		}
		const depthAllowed = input.canDropSide(pane.config, side);
		const sizeAllowed = canSplitRect(pane, side, {
			gap: input.gap,
			minPaneW: input.minPaneW,
			minPaneH: input.minPaneH
		});
		const blocked = !sizeAllowed || !depthAllowed;
		let ghostRect: Rect;
		if (side === 'left') ghostRect = { x: pane.x, y: pane.y, w: pane.w * 0.5, h: pane.h };
		else if (side === 'right')
			ghostRect = { x: pane.x + pane.w * 0.5, y: pane.y, w: pane.w * 0.5, h: pane.h };
		else if (side === 'top') ghostRect = { x: pane.x, y: pane.y, w: pane.w, h: pane.h * 0.5 };
		else ghostRect = { x: pane.x, y: pane.y + pane.h * 0.5, w: pane.w, h: pane.h * 0.5 };
		return { pane, kind: 'edge', side, ghostRect, blocked };
	}

	// Center drop merges into another pane.
	if (pane.config === input.sourceTabGroup) return null;
	return {
		pane,
		kind: 'center',
		ghostRect: { x: pane.x, y: pane.y, w: pane.w, h: pane.h },
		blocked: false
	};
}

/** Convenience helper to check if a pane id is valid for a drag hover. */
export type DropHoverPaneId = Id;
