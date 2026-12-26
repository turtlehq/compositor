// Floating positioning solver (Phase 1B §6.1).
// Computes stage-relative { x, y, side, align } for popovers, tooltips, and
// dropdown/context menus with automatic flip and viewport shift clamping.
import { getRect, getViewport } from '#platform';
import { onLayoutFlush } from '../../layout.js';

/**
 * Pure placement calculator (directly testable with mock rects).
 */
export function computeFloatingPosition(anchor, floating, viewport, opts = {}) {
	let side = opts.side ?? 'bottom';
	const align = opts.align ?? 'center';
	const sideOffset = opts.sideOffset ?? 6;
	const alignOffset = opts.alignOffset ?? 0;
	const padding = opts.collisionPadding ?? 8;
	const flip = opts.flip !== false;
	const shift = opts.shift !== false;

	const calcAxis = (s) => {
		let x = 0;
		let y = 0;
		if (s === 'top') y = anchor.y - floating.height - sideOffset;
		else if (s === 'bottom') y = anchor.y + anchor.height + sideOffset;
		else if (s === 'left') x = anchor.x - floating.width - sideOffset;
		else if (s === 'right') x = anchor.x + anchor.width + sideOffset;

		if (s === 'top' || s === 'bottom') {
			if (align === 'start') x = anchor.x + alignOffset;
			else if (align === 'end') x = anchor.x + anchor.width - floating.width + alignOffset;
			else x = anchor.x + (anchor.width - floating.width) / 2 + alignOffset;
		} else {
			if (align === 'start') y = anchor.y + alignOffset;
			else if (align === 'end') y = anchor.y + anchor.height - floating.height + alignOffset;
			else y = anchor.y + (anchor.height - floating.height) / 2 + alignOffset;
		}
		return { x, y };
	};

	let pos = calcAxis(side);

	if (flip) {
		if (side === 'bottom' && pos.y + floating.height > viewport.height - padding) {
			const alt = calcAxis('top');
			if (alt.y >= padding) { side = 'top'; pos = alt; }
		} else if (side === 'top' && pos.y < padding) {
			const alt = calcAxis('bottom');
			if (alt.y + floating.height <= viewport.height - padding) { side = 'bottom'; pos = alt; }
		} else if (side === 'right' && pos.x + floating.width > viewport.width - padding) {
			const alt = calcAxis('left');
			if (alt.x >= padding) { side = 'left'; pos = alt; }
		} else if (side === 'left' && pos.x < padding) {
			const alt = calcAxis('right');
			if (alt.x + floating.width <= viewport.width - padding) { side = 'right'; pos = alt; }
		}
	}

	if (shift) {
		const maxX = Math.max(padding, viewport.width - floating.width - padding);
		const maxY = Math.max(padding, viewport.height - floating.height - padding);
		pos.x = Math.max(padding, Math.min(maxX, pos.x));
		pos.y = Math.max(padding, Math.min(maxY, pos.y));
	}

	return {
		x: Math.round(pos.x),
		y: Math.round(pos.y),
		side,
		align
	};
}

export function resolveFloating(anchorOrRect, floatingNode, opts = {}) {
	const anchor = anchorOrRect && 'width' in anchorOrRect && 'x' in anchorOrRect
		? anchorOrRect
		: getRect(anchorOrRect);
	const floating = getRect(floatingNode);
	const viewport = getViewport();
	return computeFloatingPosition(anchor, floating, viewport, opts);
}

/**
 * Initial + post-layout re-position (panel size often 0 until flushLayout runs).
 */
export function bindFloatingPosition(getAnchor, getContent, getOpts, setPos) {
	let last = '';
	const reposition = () => {
		const anchor = getAnchor();
		const content = getContent();
		if (!anchor || !content) return;
		const pos = resolveFloating(anchor, content, getOpts());
		// This runs after every layout, and setting a position asks for one: without
		// this check an open panel lays out forever.
		const key = `${pos.x} ${pos.y} ${pos.side} ${pos.align} ${('width' in anchor ? anchor : getRect(anchor)).width}`;
		if (key === last) return;
		last = key;
		setPos(pos);
	};
	queueMicrotask(reposition);
	const timer = setTimeout(reposition, 16);
	const offLayout = onLayoutFlush(reposition);
	return () => {
		clearTimeout(timer);
		offLayout();
	};
}
