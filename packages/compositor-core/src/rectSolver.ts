// Pure-TS, QV4-safe (ES2020) layout rectangle solver (ADR-0009, ADR-0012).
// Zero DOM, CSS, or Svelte imports so it runs unchanged in Web and svelte-qml.

import {
	DEFAULT_MIN_HEIGHT_RATIO,
	DEFAULT_MIN_WIDTH_RATIO,
	type Id,
	type NodeConfig,
	type SplitConfig,
	type SplitDirection,
	type TabGroupConfig
} from './types.ts';

export interface Rect {
	x: number;
	y: number;
	w: number;
	h: number;
}

export interface ViewportSize {
	width: number;
	height: number;
}

export interface RectSolverOptions {
	/** Gap in pixels between sibling panes (symmetric gutter). Default: 6. */
	gap?: number;
	/** Outer padding around the solved root rect. Default: 0. */
	outerPadding?: number;
	/** Minimum leaf pane width in pixels. Default: 180. */
	minPaneW?: number;
	/** Minimum leaf pane height in pixels. Default: 120. */
	minPaneH?: number;
	/** Minimum width ratio floor inside a split. Default: DEFAULT_MIN_WIDTH_RATIO. */
	minWidthRatio?: number;
	/** Minimum height ratio floor inside a split. Default: DEFAULT_MIN_HEIGHT_RATIO. */
	minHeightRatio?: number;
	/** Pointer hit width/height for split resizer handles. Default: 12. */
	resizerHitSize?: number;
}

export interface PaneRect extends Rect {
	id: Id;
	path: string;
	config: TabGroupConfig;
	depth: number;
}

export interface ResizerRect extends Rect {
	id: string;
	direction: SplitDirection;
	split: SplitConfig;
	index: number;
	splitRect: Rect;
	minRatio: number;
	maxRatio: number;
	ratio: number;
}

export interface LayoutRectsResult {
	panes: Map<Id, PaneRect>;
	paneList: PaneRect[];
	resizers: ResizerRect[];
}

/** Edge of a pane's chrome where the window toolbar sits (ADR 0048 §1). */
export type ToolbarSide = 'top' | 'bottom';

export interface ContentRectOptions {
	panePadding?: number;
	borderWidth?: number;
	tabBarHeight?: number;
	headerGap?: number;
	toolbarHeight?: number;
	/** `top` puts the toolbar under the tab strip (default); `bottom` on the opposite edge. */
	toolbarSide?: ToolbarSide;
	contentInsetSide?: number;
	contentInsetBottom?: number;
}

export type HitZone =
	| { kind: 'tabbar'; paneId: Id; pane: PaneRect }
	| { kind: 'toolbar'; paneId: Id; pane: PaneRect }
	| { kind: 'edge'; paneId: Id; pane: PaneRect; side: 'left' | 'right' | 'top' | 'bottom' }
	| { kind: 'center'; paneId: Id; pane: PaneRect };

/** Chrome height for one pane, or a fixed number shared by every pane. */
export type ToolbarHeightOption = number | ((pane: PaneRect) => number);

/** Tab-bar height for one pane, or a fixed number shared by every pane. */
export type TabBarHeightOption = number | ((pane: PaneRect) => number);

export interface HitTestOptions {
	panePadding?: number;
	borderWidth?: number;
	tabBarHeight?: TabBarHeightOption;
	headerGap?: number;
	/** 0 means no toolbar; a function lets each pane have its own active-tab toolbar. */
	toolbarHeight?: ToolbarHeightOption;
	/** Default `top`; applies to every pane that has a toolbar. */
	toolbarSide?: ToolbarSide;
	edgeRatio?: number;
}

const DEFAULT_GAP = 6;
const DEFAULT_OUTER_PADDING = 0;
const DEFAULT_MIN_PANE_W = 180;
const DEFAULT_MIN_PANE_H = 120;
const DEFAULT_RESIZER_HIT = 12;

function isSplitNode(node: NodeConfig): node is SplitConfig {
	return 'splitPoints' in node;
}

/**
 * Recursive pixel-aware minimum span required by a node subtree along the
 * requested axis (`isHoriz = true` for width, `false` for height).
 */
export function minSpanForNode(
	node: NodeConfig,
	isHoriz: boolean,
	opts: RectSolverOptions = {}
): number {
	const gap = opts.gap !== undefined ? opts.gap : DEFAULT_GAP;
	const minPaneW = opts.minPaneW !== undefined ? opts.minPaneW : DEFAULT_MIN_PANE_W;
	const minPaneH = opts.minPaneH !== undefined ? opts.minPaneH : DEFAULT_MIN_PANE_H;

	if (!isSplitNode(node)) {
		return isHoriz ? minPaneW : minPaneH;
	}

	const sameAxis = (node.direction === 'horizontal') === isHoriz;
	if (sameAxis) {
		let sum = 0;
		for (let i = 0; i < node.views.length; i++) {
			sum += minSpanForNode(node.views[i]!, isHoriz, opts);
		}
		return sum + gap * Math.max(0, node.views.length - 1);
	}

	let maxSpan = 0;
	for (let i = 0; i < node.views.length; i++) {
		const childSpan = minSpanForNode(node.views[i]!, isHoriz, opts);
		if (childSpan > maxSpan) maxSpan = childSpan;
	}
	return maxSpan;
}

/**
 * Solve explicit pixel rectangles for every leaf pane and every split resizer
 * inside `viewport`. Pure and deterministic; never mutates `root`.
 */
export function computeLayoutRects(
	root: NodeConfig | undefined,
	viewport: ViewportSize,
	opts: RectSolverOptions = {}
): LayoutRectsResult {
	const panes = new Map<Id, PaneRect>();
	const paneList: PaneRect[] = [];
	const resizers: ResizerRect[] = [];

	if (!root) {
		return { panes, paneList, resizers };
	}

	const gap = opts.gap !== undefined ? opts.gap : DEFAULT_GAP;
	const outerPadding = opts.outerPadding !== undefined ? opts.outerPadding : DEFAULT_OUTER_PADDING;
	const minWidthRatio =
		opts.minWidthRatio !== undefined ? opts.minWidthRatio : DEFAULT_MIN_WIDTH_RATIO;
	const minHeightRatio =
		opts.minHeightRatio !== undefined ? opts.minHeightRatio : DEFAULT_MIN_HEIGHT_RATIO;
	const resizerHitSize =
		opts.resizerHitSize !== undefined ? opts.resizerHitSize : DEFAULT_RESIZER_HIT;
	const hit = Math.max(gap, resizerHitSize);

	const rootBox: Rect = {
		x: outerPadding,
		y: outerPadding,
		w: Math.max(0, viewport.width - outerPadding * 2),
		h: Math.max(0, viewport.height - outerPadding * 2)
	};

	const walk = (node: NodeConfig, box: Rect, path: string, depth: number) => {
		if (!isSplitNode(node)) {
			const id = (node.id && node.id.length > 0 ? node.id : path) as Id;
			const rect: PaneRect = {
				id,
				path,
				config: node,
				depth,
				x: box.x,
				y: box.y,
				w: box.w,
				h: box.h
			};
			paneList.push(rect);
			panes.set(id, rect);
			return;
		}

		const isHoriz = node.direction === 'horizontal';
		const n = node.views.length;
		const total = isHoriz ? box.w : box.h;
		const avail = Math.max(0, total - gap * (n - 1));

		for (let i = 0; i < n; i++) {
			const prevSp = i === 0 ? 0 : node.splitPoints[i - 1]!;
			const nextSp = i === n - 1 ? 1 : node.splitPoints[i]!;
			const start = prevSp * avail + i * gap;
			const span = Math.max(0, (nextSp - prevSp) * avail);
			const childBox: Rect = isHoriz
				? { x: box.x + start, y: box.y, w: span, h: box.h }
				: { x: box.x, y: box.y + start, w: box.w, h: span };
			walk(node.views[i]!, childBox, `${path}.${i}`, depth + 1);
		}

		const baseRatioFloor = isHoriz ? minWidthRatio : minHeightRatio;

		for (let i = 0; i < n - 1; i++) {
			const ratio = node.splitPoints[i]!;
			const prevPoint = i === 0 ? 0 : node.splitPoints[i - 1]!;
			const nextPoint = i === n - 2 ? 1 : node.splitPoints[i + 1]!;
			const pxFloorL = avail > 0 ? minSpanForNode(node.views[i]!, isHoriz, opts) / avail : 0;
			const pxFloorR = avail > 0 ? minSpanForNode(node.views[i + 1]!, isHoriz, opts) / avail : 0;

			let minRatio = prevPoint + Math.max(baseRatioFloor, pxFloorL);
			let maxRatio = nextPoint - Math.max(baseRatioFloor, pxFloorR);
			if (minRatio > maxRatio) {
				const fallbackMin = prevPoint + baseRatioFloor;
				const fallbackMax = nextPoint - baseRatioFloor;
				if (fallbackMin <= fallbackMax) {
					minRatio = fallbackMin;
					maxRatio = fallbackMax;
				} else {
					const mid = (prevPoint + nextPoint) / 2;
					minRatio = mid;
					maxRatio = mid;
				}
			}

			const gutterCenter = ratio * avail + i * gap + gap / 2;
			const rRect: Rect = isHoriz
				? { x: box.x + gutterCenter - hit / 2, y: box.y, w: hit, h: box.h }
				: { x: box.x, y: box.y + gutterCenter - hit / 2, w: box.w, h: hit };

			resizers.push({
				id: `rz:${path}:${i}`,
				direction: node.direction,
				split: node,
				index: i,
				splitRect: { x: box.x, y: box.y, w: box.w, h: box.h },
				minRatio,
				maxRatio,
				ratio,
				x: rRect.x,
				y: rRect.y,
				w: rRect.w,
				h: rRect.h
			});
		}
	};

	walk(root, rootBox, 'r', 0);
	return { panes, paneList, resizers };
}

/**
 * Pixel threshold check before allowing a pane to split along `side`.
 */
export function canSplitRect(
	paneRect: Rect,
	side: 'left' | 'right' | 'top' | 'bottom',
	opts: RectSolverOptions = {}
): boolean {
	const gap = opts.gap !== undefined ? opts.gap : DEFAULT_GAP;
	const minPaneW = opts.minPaneW !== undefined ? opts.minPaneW : DEFAULT_MIN_PANE_W;
	const minPaneH = opts.minPaneH !== undefined ? opts.minPaneH : DEFAULT_MIN_PANE_H;
	if (side === 'left' || side === 'right') {
		return paneRect.w >= minPaneW * 2 + gap;
	}
	return paneRect.h >= minPaneH * 2 + gap;
}

/**
 * Inner content box (L3 view host rect) inside a solved `PaneRect`.
 */
export function contentRectForPane(paneRect: Rect, opts: ContentRectOptions = {}): Rect {
	const panePadding = opts.panePadding !== undefined ? opts.panePadding : DEFAULT_GAP;
	const borderWidth = opts.borderWidth !== undefined ? opts.borderWidth : 1;
	const tabBarHeight = opts.tabBarHeight !== undefined ? opts.tabBarHeight : 28;
	const headerGap = opts.headerGap !== undefined ? opts.headerGap : DEFAULT_GAP;
	const toolbarHeight = opts.toolbarHeight !== undefined ? opts.toolbarHeight : 0;
	const toolbarSide = opts.toolbarSide !== undefined ? opts.toolbarSide : 'top';
	const contentInsetSide = opts.contentInsetSide !== undefined ? opts.contentInsetSide : 0;
	const contentInsetBottom = opts.contentInsetBottom !== undefined ? opts.contentInsetBottom : 0;

	const insetX = borderWidth + panePadding + contentInsetSide;
	const topHeader = tabBarHeight > 0 ? tabBarHeight + headerGap : 0;
	// The toolbar keeps the same breathing room under it as the tab strip has above it.
	const toolbarInset = toolbarHeight > 0 ? toolbarHeight + headerGap : 0;
	const insetTop = borderWidth + panePadding + topHeader + (toolbarSide === 'top' ? toolbarInset : 0);
	const insetBottom =
		borderWidth + panePadding + contentInsetBottom + (toolbarSide === 'bottom' ? toolbarInset : 0);

	return {
		x: paneRect.x + insetX,
		y: paneRect.y + insetTop,
		w: Math.max(0, paneRect.w - insetX * 2),
		h: Math.max(0, paneRect.h - insetTop - insetBottom)
	};
}

/**
 * Pure-coordinate drop-zone hit-testing over solved leaf panes.
 */
export function hitTestLayout(
	panes: Map<Id, PaneRect> | PaneRect[],
	point: { x: number; y: number },
	opts: HitTestOptions = {}
): HitZone | null {
	const panePadding = opts.panePadding !== undefined ? opts.panePadding : DEFAULT_GAP;
	const borderWidth = opts.borderWidth !== undefined ? opts.borderWidth : 1;
	const rawTabBar = opts.tabBarHeight !== undefined ? opts.tabBarHeight : 28;
	const headerGap = opts.headerGap !== undefined ? opts.headerGap : DEFAULT_GAP;
	const toolbarSide = opts.toolbarSide !== undefined ? opts.toolbarSide : 'top';
	const edgeRatio = opts.edgeRatio !== undefined ? opts.edgeRatio : 0.25;

	const list: PaneRect[] = Array.isArray(panes) ? panes : Array.from(panes.values());
	let target: PaneRect | null = null;
	for (let i = 0; i < list.length; i++) {
		const p = list[i]!;
		if (point.x >= p.x && point.x <= p.x + p.w && point.y >= p.y && point.y <= p.y + p.h) {
			target = p;
			break;
		}
	}
	if (!target) return null;

	const tabBarHeight = typeof rawTabBar === 'function' ? rawTabBar(target) : rawTabBar;
	const tabBottom = target.y + borderWidth + panePadding + tabBarHeight;
	if (tabBarHeight > 0 && point.y <= tabBottom) {
		return { kind: 'tabbar', paneId: target.id, pane: target };
	}

	const rawToolbar = opts.toolbarHeight !== undefined ? opts.toolbarHeight : 0;
	const toolbarHeight = typeof rawToolbar === 'function' ? rawToolbar(target) : rawToolbar;
	let bodyTop = tabBarHeight > 0 ? tabBottom + headerGap : target.y + borderWidth + panePadding;
	let bodyBottom = target.y + target.h - borderWidth - panePadding;

	if (toolbarHeight > 0) {
		if (toolbarSide === 'top') {
			const toolbarBottom = bodyTop + toolbarHeight;
			if (point.y >= bodyTop && point.y <= toolbarBottom) {
				return { kind: 'toolbar', paneId: target.id, pane: target };
			}
			bodyTop = Math.min(bodyBottom, toolbarBottom + headerGap);
		} else {
			const toolbarTop = bodyBottom - toolbarHeight;
			if (point.y >= toolbarTop) {
				return { kind: 'toolbar', paneId: target.id, pane: target };
			}
			bodyBottom = Math.max(bodyTop, toolbarTop - headerGap);
		}
	}

	const bodyW = Math.max(1, target.w);
	const bodyH = Math.max(1, bodyBottom - bodyTop);

	const dLeft = (point.x - target.x) / bodyW;
	const dRight = (target.x + target.w - point.x) / bodyW;
	const dTop = (point.y - bodyTop) / bodyH;
	const dBottom = (bodyBottom - point.y) / bodyH;

	let minD = dLeft;
	let side: 'left' | 'right' | 'top' | 'bottom' = 'left';
	if (dRight < minD) {
		minD = dRight;
		side = 'right';
	}
	if (dTop < minD) {
		minD = dTop;
		side = 'top';
	}
	if (dBottom < minD) {
		minD = dBottom;
		side = 'bottom';
	}

	if (minD < edgeRatio) {
		return { kind: 'edge', paneId: target.id, pane: target, side };
	}

	return { kind: 'center', paneId: target.id, pane: target };
}
