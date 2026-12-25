// Pure-JS CSS Flexbox & Grid layout engine for Qt Quick items.
//
// Any element with `layout.display === 'flex'` or `'grid'` lays out its flow
// children by computing x, y, width, and height in JS and writing them to the
// QML items. Non-flex/non-grid subtrees keep native QML positioning untouched.

const roots = new Map();
const portalNodes = new Set();
const resizeListeners = new Set();
const dprListeners = new Set();
let lastViewportWidth = 560;
let lastViewportHeight = 460;
let currentDpr = 1;
let scheduled = false;
const layoutFlushListeners = new Set();

/** Layer 2 floating menus re-position after measure (Popover, Dropdown, Tooltip). */
export function onLayoutFlush(fn) {
	layoutFlushListeners.add(fn);
	return () => layoutFlushListeners.delete(fn);
}

export function registerPortal(node) {
	portalNodes.add(node);
	scheduleLayout();
}

export function unregisterPortal(node) {
	portalNodes.delete(node);
}

export function getViewportSize() {
	for (const root of roots.keys()) {
		if (root.item && root.item.width > 0) {
			return { width: root.item.width, height: root.item.height || lastViewportHeight };
		}
	}
	return { width: lastViewportWidth, height: lastViewportHeight };
}

export function getDevicePixelRatio() {
	return currentDpr;
}

export function setDevicePixelRatio(dpr) {
	const next = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
	if (next === currentDpr) return;
	currentDpr = next;
	for (const fn of dprListeners) fn(currentDpr);
}

export function onDevicePixelRatioChange(fn) {
	dprListeners.add(fn);
	return () => dprListeners.delete(fn);
}

export function getViewportWidth() {
	for (const root of roots.keys()) {
		if (root.item && root.item.width > 0) return root.item.width;
	}
	return lastViewportWidth;
}

export function onViewportResize(fn) {
	resizeListeners.add(fn);
	return () => resizeListeners.delete(fn);
}

export function offViewportResize(fn) {
	resizeListeners.delete(fn);
}

export function registerRoot(root) {
	const stage = root.item;
	const onResize = () => {
		if (stage && stage.width > 0 && stage.width !== lastViewportWidth) {
			lastViewportWidth = stage.width;
			for (const fn of resizeListeners) fn(lastViewportWidth);
		}
		scheduleLayout();
	};
	if (stage && typeof stage.widthChanged?.connect === 'function') {
		stage.widthChanged.connect(onResize);
		stage.heightChanged.connect(onResize);
	}
	let dprProbe = null;
	if (stage && typeof Qt !== 'undefined' && typeof Qt.createQmlObject === 'function') {
		try {
			dprProbe = Qt.createQmlObject(
				'import QtQuick\nimport QtQuick.Window\nQtObject { readonly property real dpr: Screen.devicePixelRatio }',
				stage,
				'svelte-qml:dpr'
			);
			if (dprProbe && dprProbe.dpr > 0) setDevicePixelRatio(dprProbe.dpr);
			if (typeof dprProbe?.dprChanged?.connect === 'function') {
				dprProbe.dprChanged.connect(() => setDevicePixelRatio(dprProbe.dpr));
			}
		} catch {}
	}
	if (stage && stage.width > 0) lastViewportWidth = stage.width;
	roots.set(root, { stage, onResize, dprProbe });
	scheduleLayout();
}

export function unregisterRoot(root) {
	const entry = roots.get(root);
	if (!entry) return;
	if (entry.stage && typeof entry.stage.widthChanged?.disconnect === 'function') {
		entry.stage.widthChanged.disconnect(entry.onResize);
		entry.stage.heightChanged.disconnect(entry.onResize);
	}
	if (entry.dprProbe && typeof entry.dprProbe.destroy === 'function') {
		entry.dprProbe.destroy();
	}
	roots.delete(root);
}

export function scheduleLayout() {
	if (scheduled) return;
	scheduled = true;
	queueMicrotask(() => {
		scheduled = false;
		flushLayout();
	});
}

export function flushLayout() {
	let stageW = lastViewportWidth;
	let stageH = lastViewportHeight;
	for (const root of roots.keys()) {
		const stage = root.item;
		if (!stage) continue;
		const w = stage.width || 0;
		const h = stage.height || 0;
		if (w <= 0 && h <= 0) continue;
		stageW = w;
		stageH = h;
		lastViewportWidth = w;
		lastViewportHeight = h;
		for (const child of root.children) {
			layoutSubtree(child, w, h, true);
		}
	}
	// Lay out mounted <portal> subtrees against stage dimensions so centered
	// Dialog backdrops (`flex w-full h-full`) and Floating popovers resolve cleanly.
	for (const portal of portalNodes) {
		if (portal.item) {
			portal.item.x = 0;
			portal.item.y = 0;
			portal.item.width = stageW;
			portal.item.height = stageH;
		}
		for (const child of portal.children) {
			if (isFloatingPortalChild(child)) layoutFloatingPortalChild(child, stageW, stageH);
			else layoutSubtree(child, stageW, stageH, true);
		}
	}
	for (const fn of layoutFlushListeners) fn();
}

function isFlowChild(node) {
	if (node.type !== 'element') return false;
	const style = node.layout;
	if (style?.position === 'absolute') return false;
	if (style?.visible === false || node.item.visible === false) return false;
	// Anchor-based overlays (e.g. <mouse-area class="inset-0" />) stay out of flex flow.
	if (
		node.attributes['anchors.fill'] ||
		node.attributes['anchors.centerIn'] ||
		node.twDeferred?.has('anchors.fill') ||
		node.twDeferred?.has('anchors.centerIn')
	) {
		return false;
	}
	return true;
}

function explicitDim(node, axis) {
	// Explicit attribute (e.g. width={120}) takes precedence over class layout style.
	if (typeof node.attributes[axis] === 'number') return node.attributes[axis];
	const v = node.layout?.[axis];
	if (v !== undefined) return v;
	return null;
}

function isAbsoluteChild(node) {
	if (node.type !== 'element') return false;
	const style = node.layout;
	if (style?.visible === false || node.item.visible === false) return false;
	if (
		node.attributes['anchors.fill'] ||
		node.attributes['anchors.centerIn'] ||
		node.twDeferred?.has('anchors.fill') ||
		node.twDeferred?.has('anchors.centerIn')
	) {
		return false;
	}
	return style?.position === 'absolute';
}

function isFloatingPortalChild(node) {
	if (node.type !== 'element') return false;
	if (node.layout?.position !== 'absolute') return false;
	return typeof node.attributes?.x === 'number' && typeof node.attributes?.y === 'number';
}

function layoutFloatingPortalChild(node, stageW, stageH) {
	const measured = measure(node, stageW, stageH);
	const w = Math.max(1, Math.round(measured.width));
	const h = Math.max(1, Math.round(measured.height));
	node.item.x = node.attributes.x;
	node.item.y = node.attributes.y;
	if (node.layout?.display === 'flex') {
		layoutFlex(node, w, h);
	} else if (node.layout?.display === 'grid') {
		layoutGrid(node, w, h);
	} else {
		node.item.width = w;
		node.item.height = h;
		for (const grand of node.children) {
			layoutSubtree(grand, w, h, false);
		}
	}
}

function orderedFlowChildren(node) {
	const flow = node.children.filter(isFlowChild);
	if (flow.length <= 1) return flow;
	let hasOrder = false;
	for (const c of flow) {
		if (c.layout?.order) { hasOrder = true; break; }
	}
	if (!hasOrder) return flow;
	return flow
		.map((c, idx) => ({ c, order: c.layout?.order ?? 0, idx }))
		.sort((a, b) => a.order - b.order || a.idx - b.idx)
		.map((e) => e.c);
}

function resolveConstraint(spec, avail) {
	if (spec == null) return null;
	if (typeof spec === 'number') return spec;
	if (spec === 'full' && avail != null) return avail;
	if (typeof spec === 'object' && typeof spec.pct === 'number' && avail != null) return avail * spec.pct;
	return null;
}

function clamp(val, min, max, avail = null) {
	const lo = resolveConstraint(min, avail);
	const hi = resolveConstraint(max, avail);
	if (lo != null && val < lo) val = lo;
	if (hi != null && val > hi) val = hi;
	return val;
}

function resolveDim(spec, avail) {
	if (typeof spec === 'number') return spec;
	if (spec === 'full' && avail != null) return avail;
	if (typeof spec === 'object' && spec !== null && typeof spec.pct === 'number' && avail != null) {
		return avail * spec.pct;
	}
	return null;
}

function layoutAbsoluteChildren(node, boxW, boxH) {
	for (const child of node.children) {
		if (!isAbsoluteChild(child)) continue;
		const cs = child.layout ?? {};
		const m = margins(child);
		const wSpec = explicitDim(child, 'width');
		const hSpec = explicitDim(child, 'height');
		const measured = measure(child, boxW, boxH);

		let cw;
		if (wSpec == null && cs.left != null && cs.right != null) {
			cw = Math.max(0, boxW - cs.left - cs.right - m.left - m.right);
		} else {
			cw = measured.width;
		}
		cw = clamp(cw, cs.minWidth, cs.maxWidth, boxW);

		let ch;
		if (hSpec == null && cs.top != null && cs.bottom != null) {
			ch = Math.max(0, boxH - cs.top - cs.bottom - m.top - m.bottom);
		} else {
			ch = measured.height;
		}
		ch = clamp(ch, cs.minHeight, cs.maxHeight, boxH);

		let x = m.left;
		if (cs.left != null) x = cs.left + m.left;
		else if (cs.right != null) x = boxW - cs.right - cw - m.right;

		let y = m.top;
		if (cs.top != null) y = cs.top + m.top;
		else if (cs.bottom != null) y = boxH - cs.bottom - ch - m.bottom;

		child.item.x = Math.round(x);
		child.item.y = Math.round(y);
		const rw = Math.round(cw);
		const rh = Math.round(ch);

		if (child.layout?.display === 'grid') {
			layoutGrid(child, rw, rh);
		} else if (child.layout?.display === 'flex') {
			layoutFlex(child, rw, rh);
		} else {
			child.item.width = rw;
			child.item.height = rh;
			for (const grand of child.children) {
				layoutSubtree(grand, rw, rh, false);
			}
		}
	}
}

function margins(node) {
	const s = node.layout;
	return {
		top: s?.marginTop ?? 0,
		right: s?.marginRight ?? 0,
		bottom: s?.marginBottom ?? 0,
		left: s?.marginLeft ?? 0
	};
}

function paddings(node) {
	const s = node.layout;
	return {
		top: s?.paddingTop ?? 0,
		right: s?.paddingRight ?? 0,
		bottom: s?.paddingBottom ?? 0,
		left: s?.paddingLeft ?? 0
	};
}

function applyAspectRatio(w, h, s) {
	if (!s.aspectRatio || s.aspectRatio <= 0) return [w, h];
	if (w !== null && h === null) {
		h = clamp(w / s.aspectRatio, s.minHeight, s.maxHeight);
	} else if (h !== null && w === null) {
		w = clamp(h * s.aspectRatio, s.minWidth, s.maxWidth);
	}
	return [w, h];
}

function placeGrid(node, cols, colW, colGap, rowGap, gridRows, innerH, mode) {
	const flowChildren = orderedFlowChildren(node);
	const occupied = [];
	const isOccupied = (r, c) => Boolean(occupied[r]?.[c]);
	const markOccupied = (r, c, rs, cs) => {
		for (let rr = r; rr < r + rs; rr++) {
			if (!occupied[rr]) occupied[rr] = [];
			for (let cc = c; cc < c + cs; cc++) occupied[rr][cc] = true;
		}
	};

	const placements = [];
	let curRow = 0;
	let curCol = 0;
	let maxRow = gridRows ?? 0;

	for (const child of flowChildren) {
		const cs = child.layout ?? {};
		const m = margins(child);
		const colSpan = cs.colSpan === 'full' ? cols : Math.min(cols, Math.max(1, cs.colSpan ?? 1));
		const rowSpan = cs.rowSpan === 'full' ? Math.max(1, gridRows ?? 1) : Math.max(1, cs.rowSpan ?? 1);

		while (true) {
			if (curCol + colSpan > cols) {
				curRow++;
				curCol = 0;
			}
			let fits = true;
			for (let rr = curRow; rr < curRow + rowSpan && fits; rr++) {
				for (let cc = curCol; cc < curCol + colSpan; cc++) {
					if (isOccupied(rr, cc)) { fits = false; break; }
				}
			}
			if (fits) break;
			curCol++;
		}

		markOccupied(curRow, curCol, rowSpan, colSpan);
		if (curRow + rowSpan > maxRow) maxRow = curRow + rowSpan;

		const cellW = Math.max(0, colSpan * colW + (colSpan - 1) * colGap - m.left - m.right);
		const cm = measure(child, cellW, null, mode);
		if (cs.aspectRatio && explicitDim(child, 'height') == null) {
			cm.height = clamp(cellW / cs.aspectRatio, cs.minHeight, cs.maxHeight);
		}
		placements.push({ child, cs, m, row: curRow, col: curCol, rowSpan, colSpan, cellW, measured: cm });
		curCol += colSpan;
	}

	const rowHeights = new Array(maxRow).fill(0);
	if (gridRows && innerH != null && innerH > 0) {
		const equalH = Math.max(0, (innerH - (maxRow - 1) * rowGap) / maxRow);
		rowHeights.fill(equalH);
	} else {
		for (const item of placements) {
			if (item.rowSpan === 1) {
				const h = item.measured.height + item.m.top + item.m.bottom;
				if (h > rowHeights[item.row]) rowHeights[item.row] = h;
			}
		}
		for (const item of placements) {
			if (item.rowSpan > 1) {
				const needed = item.measured.height + item.m.top + item.m.bottom;
				let spanned = (item.rowSpan - 1) * rowGap;
				for (let r = item.row; r < item.row + item.rowSpan; r++) spanned += rowHeights[r];
				if (needed > spanned) {
					const extra = (needed - spanned) / item.rowSpan;
					for (let r = item.row; r < item.row + item.rowSpan; r++) rowHeights[r] += extra;
				}
			}
		}
	}

	let totalH = 0;
	for (let r = 0; r < maxRow; r++) {
		totalH += rowHeights[r] + (r > 0 ? rowGap : 0);
	}
	return { placements, rowHeights, maxRow, totalH };
}

// `mode` is only set while finding a content height (see autoMinHeight):
// 'content' ignores the node's own height, 'nested' is its descendants. Neither
// may fall back to item.height, which is this engine's own previous output.
function measure(node, availW, availH, mode = null) {
	const s = node.layout ?? {};
	const childMode = mode && 'nested';
	const wSpec = explicitDim(node, 'width');
	const hSpec = mode === 'content' ? null : explicitDim(node, 'height');

	let w = resolveDim(wSpec, availW);
	let h = resolveDim(hSpec, availH);

	if (w !== null) w = clamp(w, s.minWidth, s.maxWidth, availW);
	if (h !== null) h = clamp(h, s.minHeight, s.maxHeight, availH);
	[w, h] = applyAspectRatio(w, h, s);

	if (w !== null && h !== null) return { width: w, height: h };

	if (s.display === 'grid') {
		const pad = paddings(node);
		const cols = Math.max(1, s.gridCols ?? 1);
		const colGap = s.columnGap ?? s.gap ?? 0;
		const rowGap = s.rowGap ?? s.gap ?? 0;
		const children = orderedFlowChildren(node);
		const innerW = w !== null
			? Math.max(0, w - pad.left - pad.right)
			: (availW != null ? Math.max(0, availW - pad.left - pad.right) : null);

		let colW;
		if (innerW !== null) {
			colW = Math.max(0, (innerW - (cols - 1) * colGap) / cols);
		} else {
			let maxChildW = 0;
			for (const child of children) {
				const cm = measure(child, null, null, childMode);
				if (cm.width > maxChildW) maxChildW = cm.width;
			}
			colW = maxChildW;
		}

		const { totalH } = placeGrid(node, cols, colW, colGap, rowGap, s.gridRows, null, childMode);

		const contentW = cols * colW + (cols - 1) * colGap;
		if (w === null) w = clamp(contentW + pad.left + pad.right, s.minWidth, s.maxWidth, availW);
		if (h === null) h = clamp(totalH + pad.top + pad.bottom, s.minHeight, s.maxHeight, availH);
		[w, h] = applyAspectRatio(w, h, s);
		return { width: w, height: h };
	}

	if (s.display === 'flex') {
		const pad = paddings(node);
		const innerAvailW = w !== null ? Math.max(0, w - pad.left - pad.right) : (availW != null ? Math.max(0, availW - pad.left - pad.right) : null);
		const innerAvailH = h !== null ? Math.max(0, h - pad.top - pad.bottom) : (availH != null ? Math.max(0, availH - pad.top - pad.bottom) : null);

		const dir = s.flexDirection ?? 'row';
		const isRow = dir === 'row' || dir === 'row-reverse';
		const wrap = s.flexWrap === 'wrap';
		const mainGap = isRow ? (s.columnGap ?? s.gap ?? 0) : (s.rowGap ?? s.gap ?? 0);
		const crossGap = isRow ? (s.rowGap ?? s.gap ?? 0) : (s.columnGap ?? s.gap ?? 0);
		const children = node.children.filter(isFlowChild);

		const maxMain = isRow ? innerAvailW : innerAvailH;

		if (!wrap && maxMain != null && children.length > 0) {
			const { main, cross } = measureFlexSingleLine(
				children,
				maxMain,
				isRow ? innerAvailH : innerAvailW,
				isRow,
				mainGap,
				childMode
			);
			const contentW = isRow ? main : cross;
			const contentH = isRow ? cross : main;
			if (w === null) w = clamp(contentW + pad.left + pad.right, s.minWidth, s.maxWidth, availW);
			if (h === null) h = clamp(contentH + pad.top + pad.bottom, s.minHeight, s.maxHeight, availH);
			[w, h] = applyAspectRatio(w, h, s);
			return { width: w, height: h };
		}

		let lineMain = 0;
		let lineCross = 0;
		let totalMain = 0;
		let totalCross = 0;
		let lineCount = 0;
		let itemsInLine = 0;

		for (const child of children) {
			const m = margins(child);
			const cm = measure(child, innerAvailW, innerAvailH, childMode);
			const cMain = (isRow ? cm.width + m.left + m.right : cm.height + m.top + m.bottom);
			const cCross = (isRow ? cm.height + m.top + m.bottom : cm.width + m.left + m.right);

			const needed = itemsInLine > 0 ? mainGap + cMain : cMain;
			if (wrap && itemsInLine > 0 && maxMain != null && lineMain + needed > maxMain) {
				if (lineMain > totalMain) totalMain = lineMain;
				totalCross += (lineCount > 0 ? crossGap : 0) + lineCross;
				lineCount++;
				lineMain = cMain;
				lineCross = cCross;
				itemsInLine = 1;
			} else {
				lineMain += needed;
				if (cCross > lineCross) lineCross = cCross;
				itemsInLine++;
			}
		}

		if (itemsInLine > 0) {
			if (lineMain > totalMain) totalMain = lineMain;
			totalCross += (lineCount > 0 ? crossGap : 0) + lineCross;
		}

		const contentW = isRow ? totalMain : totalCross;
		const contentH = isRow ? totalCross : totalMain;
		if (w === null) w = clamp(contentW + pad.left + pad.right, s.minWidth, s.maxWidth, availW);
		if (h === null) h = clamp(contentH + pad.top + pad.bottom, s.minHeight, s.maxHeight, availH);
		[w, h] = applyAspectRatio(w, h, s);
		return { width: w, height: h };
	}

	// Non-flex leaf (Text, Rectangle, Image, etc.)
	const item = node.item;
	const intrinsicW = item.implicitWidth > 0 ? item.implicitWidth : (item.width || 0);
	const intrinsicH = item.implicitHeight > 0 ? item.implicitHeight : (mode ? 0 : item.height || 0);

	if (w === null) w = clamp(intrinsicW, s.minWidth, s.maxWidth, availW);
	if (h === null) h = clamp(intrinsicH, s.minHeight, s.maxHeight, availH);
	[w, h] = applyAspectRatio(w, h, s);
	return { width: w, height: h };
}

function updateScrollMetrics(node, boxW, boxH, contentW, contentH) {
	if (!node.scrollView) return;
	const s = node.layout ?? {};
	node.scrollView.contentWidth = Math.max(Math.round(boxW), Math.round(contentW));
	node.scrollView.contentHeight = Math.max(Math.round(boxH), Math.round(contentH));
	// Flickable.HorizontalFlick = 1, VerticalFlick = 2, HorizontalAndVerticalFlick = 3
	node.scrollView.flickableDirection = s.scrollX && s.scrollY ? 3 : (s.scrollX ? 1 : 2);
}

function layoutGrid(node, boxW, boxH) {
	const s = node.layout ?? {};
	node.item.width = boxW;
	node.item.height = boxH;

	const pad = paddings(node);
	const innerW = Math.max(0, boxW - pad.left - pad.right);
	const innerH = Math.max(0, boxH - pad.top - pad.bottom);
	const cols = Math.max(1, s.gridCols ?? 1);
	const colGap = s.columnGap ?? s.gap ?? 0;
	const rowGap = s.rowGap ?? s.gap ?? 0;
	const alignItems = s.alignItems ?? 'stretch';
	const justifyItems = s.justifyItems ?? 'stretch';
	const colW = Math.max(0, (innerW - (cols - 1) * colGap) / cols);

	const flowChildren = orderedFlowChildren(node);
	if (flowChildren.length === 0) {
		layoutAbsoluteChildren(node, boxW, boxH);
		return;
	}

	const { placements, rowHeights, maxRow, totalH } = placeGrid(node, cols, colW, colGap, rowGap, s.gridRows, s.scrollY ? null : innerH);

	const rowY = new Array(maxRow).fill(pad.top);
	for (let r = 1; r < maxRow; r++) {
		rowY[r] = rowY[r - 1] + rowHeights[r - 1] + rowGap;
	}

	for (const item of placements) {
		let spanH = (item.rowSpan - 1) * rowGap;
		for (let r = item.row; r < item.row + item.rowSpan; r++) spanH += rowHeights[r];

		const align = item.cs.alignSelf && item.cs.alignSelf !== 'auto' ? item.cs.alignSelf : alignItems;
		const just = item.cs.justifySelf && item.cs.justifySelf !== 'auto' ? item.cs.justifySelf : justifyItems;

		const wSpec = explicitDim(item.child, 'width');
		let childW = item.cellW;
		if (just !== 'stretch' && wSpec == null) {
			childW = Math.min(item.cellW, item.measured.width);
		} else if (wSpec != null) {
			childW = Math.min(item.cellW, item.measured.width);
		}
		const freeX = item.cellW - childW;
		let xOff = 0;
		if (just === 'center') xOff = freeX / 2;
		else if (just === 'flex-end') xOff = freeX;

		const hSpec = explicitDim(item.child, 'height');
		let childH = item.measured.height;
		if (align === 'stretch' && hSpec == null && !item.cs.aspectRatio) {
			childH = Math.max(0, spanH - item.m.top - item.m.bottom);
		}
		const freeY = spanH - (childH + item.m.top + item.m.bottom);
		let yOff = 0;
		if (align === 'center') yOff = freeY / 2;
		else if (align === 'flex-end') yOff = freeY;

		const x = pad.left + item.col * (colW + colGap) + item.m.left + xOff;
		const y = rowY[item.row] + yOff + item.m.top;
		const cw = Math.round(childW);
		const ch = Math.round(childH);

		item.child.item.x = Math.round(x);
		item.child.item.y = Math.round(y);

		if (item.child.layout?.display === 'grid') {
			layoutGrid(item.child, cw, ch);
		} else if (item.child.layout?.display === 'flex') {
			layoutFlex(item.child, cw, ch);
		} else {
			item.child.item.width = cw;
			item.child.item.height = ch;
			for (const grand of item.child.children) {
				layoutSubtree(grand, cw, ch, false);
			}
		}
	}

	layoutAbsoluteChildren(node, boxW, boxH);
	updateScrollMetrics(node, boxW, boxH, pad.left + cols * colW + (cols - 1) * colGap + pad.right, pad.top + totalH + pad.bottom);
}

// CSS `min-height: auto`: a column item never gets smaller than its content
// unless it scrolls or clips. Rows have no such floor here, because measure()
// only knows an item's unwrapped width, and flooring at that would stop text
// from wrapping or eliding.
function autoMinHeight(child, availW, availH) {
	if (child.layout?.scrollX || child.layout?.scrollY || child.item.clip) return 0;
	const content = measure(child, availW, null, 'content').height;
	const spec = resolveDim(explicitDim(child, 'height'), availH);
	return spec === null ? content : Math.min(spec, content);
}

// Single flex line with a known inner main size: grow/shrink, then re-measure cross
// axis at allocated main so wrapped flex-1 children (e.g. tab bars) get height right.
function measureFlexSingleLine(children, innerMain, innerCross, isRow, mainGap, childMode) {
	const entries = children.map((child) => {
		const cs = child.layout ?? {};
		const m = margins(child);
		const mainMargin = isRow ? m.left + m.right : m.top + m.bottom;
		const crossMargin = isRow ? m.top + m.bottom : m.left + m.right;
		const measured = measure(child, isRow ? innerMain : innerCross, isRow ? innerCross : innerMain, childMode);
		const grow = cs.flexGrow ?? 0;
		const shrink = cs.flexShrink ?? 1;
		const basis = cs.flexBasis;
		let baseMain = isRow ? measured.width : measured.height;
		if (typeof basis === 'number') baseMain = basis;
		return { child, cs, mainMargin, crossMargin, grow, shrink, baseMain };
	});

	const line = entries.map((e) => ({ ...e, mainSize: e.baseMain }));
	const gaps = Math.max(0, line.length - 1) * mainGap;
	const limit = (e, size) => Math.max(0, size);
	resolveFlexibleLengths(line, innerMain, gaps, true, limit);

	let totalMain = gaps;
	let lineCross = 0;
	for (const e of line) {
		totalMain += e.mainSize + e.mainMargin;
		const rem = isRow
			? measure(e.child, Math.max(0, e.mainSize), innerCross, childMode)
			: measure(e.child, innerCross, Math.max(0, e.mainSize), childMode);
		const cross = (isRow ? rem.height : rem.width) + e.crossMargin;
		if (cross > lineCross) lineCross = cross;
	}

	return { main: totalMain, cross: lineCross };
}

// Resolve main sizes on one flex line (CSS Flexbox 9.7): share out the free
// space, pin the items that hit a min or max, then share again among the rest.
function resolveFlexibleLengths(line, innerMain, gaps, canShrink, limit) {
	let hypothetical = gaps;
	for (const e of line) {
		e.mainSize = limit(e, e.baseMain);
		hypothetical += e.mainSize + e.mainMargin;
	}
	const growing = hypothetical < innerMain;
	if (!growing && !canShrink) return;

	const factor = (e) => (growing ? e.grow : e.shrink * e.baseMain);
	// Items already pinned by a limit in this direction do not take part.
	let active = line.filter(
		(e) => factor(e) > 0 && (growing ? e.mainSize >= e.baseMain : e.mainSize <= e.baseMain)
	);
	while (active.length > 0) {
		let free = innerMain - gaps;
		let total = 0;
		for (const e of line) free -= e.mainMargin + (active.includes(e) ? e.baseMain : e.mainSize);
		for (const e of active) total += factor(e);

		let violation = 0;
		for (const e of active) {
			const size = e.baseMain + (free * factor(e)) / total;
			e.mainSize = limit(e, size);
			e.violation = e.mainSize - size;
			violation += e.violation;
		}
		if (violation === 0) break;
		active = active.filter((e) => (violation > 0 ? e.violation <= 0 : e.violation >= 0));
	}
}

function layoutFlex(node, boxW, boxH) {
	const s = node.layout ?? {};
	node.item.width = boxW;
	node.item.height = boxH;

	const pad = paddings(node);
	const innerW = Math.max(0, boxW - pad.left - pad.right);
	const innerH = Math.max(0, boxH - pad.top - pad.bottom);

	const dir = s.flexDirection ?? 'row';
	const isRow = dir === 'row' || dir === 'row-reverse';
	const isReverse = dir === 'row-reverse' || dir === 'column-reverse';
	const wrap = s.flexWrap === 'wrap';
	const justify = s.justifyContent ?? 'flex-start';
	const alignItems = s.alignItems ?? 'stretch';
	const alignContent = s.alignContent ?? 'flex-start';

	const mainGap = isRow ? (s.columnGap ?? s.gap ?? 0) : (s.rowGap ?? s.gap ?? 0);
	const crossGap = isRow ? (s.rowGap ?? s.gap ?? 0) : (s.columnGap ?? s.gap ?? 0);
	const innerMain = isRow ? innerW : innerH;
	const innerCross = isRow ? innerH : innerW;

	const flowChildren = orderedFlowChildren(node);
	if (flowChildren.length === 0) {
		layoutAbsoluteChildren(node, boxW, boxH);
		return;
	}

	// Build child entries with base main/cross sizes.
	const entries = flowChildren.map((child) => {
		const cs = child.layout ?? {};
		const m = margins(child);
		const mainMargin = isRow ? m.left + m.right : m.top + m.bottom;
		const crossMargin = isRow ? m.top + m.bottom : m.left + m.right;
		const measured = measure(child, innerW, innerH);

		const grow = cs.flexGrow ?? 0;
		const shrink = cs.flexShrink ?? 1;
		const basis = cs.flexBasis;

		let baseMain;
		if (typeof basis === 'number') {
			baseMain = basis;
		} else {
			baseMain = isRow ? measured.width : measured.height;
		}

		const crossSpec = explicitDim(child, isRow ? 'height' : 'width');
		const baseCross = isRow ? measured.height : measured.width;

		return {
			child,
			cs,
			m,
			mainMargin,
			crossMargin,
			grow,
			shrink,
			baseMain,
			mainSize: baseMain,
			baseCross,
			crossSpec
		};
	});

	// Partition into flex lines.
	const lines = [];
	let currentLine = [];
	let cursorMain = 0;

	for (const entry of entries) {
		const outerMain = entry.baseMain + entry.mainMargin;
		const needed = currentLine.length > 0 ? mainGap + outerMain : outerMain;
		if (wrap && currentLine.length > 0 && cursorMain + needed > innerMain) {
			lines.push(currentLine);
			currentLine = [entry];
			cursorMain = outerMain;
		} else {
			currentLine.push(entry);
			cursorMain += needed;
		}
	}
	if (currentLine.length > 0) lines.push(currentLine);

	// Resolve main-axis flex grow/shrink and compute each line's cross size.
	const scrollsMain = Boolean((isRow && s.scrollX) || (!isRow && s.scrollY));
	const limitMain = (e, size) => {
		let min = isRow ? e.cs.minWidth : e.cs.minHeight;
		// The floor never exceeds an item's natural size, so only look it up
		// when the item starts from a flex-basis or is being shrunk.
		if (!isRow && min == null && (typeof e.cs.flexBasis === 'number' || size < e.baseMain)) {
			min = e.autoMin ??= autoMinHeight(e.child, innerW, innerH);
		}
		return Math.max(0, clamp(size, min, isRow ? e.cs.maxWidth : e.cs.maxHeight));
	};
	const lineMeta = lines.map((line) => {
		const gaps = Math.max(0, line.length - 1) * mainGap;
		resolveFlexibleLengths(line, innerMain, gaps, !scrollsMain, limitMain);

		let lineCross = 0;
		for (const e of line) {
			const rem = isRow
				? measure(e.child, Math.max(0, e.mainSize), innerCross)
				: measure(e.child, innerCross, Math.max(0, e.mainSize));
			e.baseCross = isRow ? rem.height : rem.width;
			const cross = e.baseCross + e.crossMargin;
			if (cross > lineCross) lineCross = cross;
		}

		return { line, lineCross };
	});

	// Stretch single-line cross size to the container, but never below content height.
	if (!wrap && lineMeta.length === 1) {
		lineMeta[0].lineCross = Math.max(lineMeta[0].lineCross, innerCross);
	}

	// Cross-axis positioning of lines (alignContent).
	const totalCrossGaps = Math.max(0, lineMeta.length - 1) * crossGap;
	const sumLineCross = lineMeta.reduce((acc, lm) => acc + lm.lineCross, 0) + totalCrossGaps;
	const freeCross = Math.max(0, innerCross - sumLineCross);

	let crossPos = 0;
	let extraCrossGap = 0;
	if (lineMeta.length > 1) {
		if (alignContent === 'center') crossPos = freeCross / 2;
		else if (alignContent === 'flex-end') crossPos = freeCross;
		else if (alignContent === 'space-between') extraCrossGap = freeCross / (lineMeta.length - 1);
		else if (alignContent === 'stretch') {
			const add = freeCross / lineMeta.length;
			for (const lm of lineMeta) lm.lineCross += add;
		}
	}

	// Position items on each line and recurse into children.
	let maxMainEnd = 0;
	for (const { line, lineCross } of lineMeta) {
		const ordered = isReverse ? [...line].reverse() : line;
		const gaps = Math.max(0, ordered.length - 1) * mainGap;
		let lineUsed = gaps;
		for (const e of ordered) lineUsed += e.mainSize + e.mainMargin;
		if (lineUsed > maxMainEnd) maxMainEnd = lineUsed;
		const remaining = Math.max(0, innerMain - lineUsed);

		let mainPos = 0;
		let extraMainGap = 0;
		if (justify === 'center') {
			mainPos = remaining / 2;
		} else if (justify === 'flex-end') {
			mainPos = remaining;
		} else if (justify === 'space-between' && ordered.length > 1) {
			extraMainGap = remaining / (ordered.length - 1);
		} else if (justify === 'space-around' && ordered.length > 0) {
			const step = remaining / ordered.length;
			mainPos = step / 2;
			extraMainGap = step;
		} else if (justify === 'space-evenly' && ordered.length > 0) {
			const step = remaining / (ordered.length + 1);
			mainPos = step;
			extraMainGap = step;
		}

		for (let i = 0; i < ordered.length; i++) {
			const e = ordered[i];
			const align = e.cs.alignSelf && e.cs.alignSelf !== 'auto' ? e.cs.alignSelf : alignItems;

			let crossSize = e.baseCross;
			if (align === 'stretch' && e.crossSpec == null) {
				crossSize = Math.max(0, lineCross - e.crossMargin);
			}
			const minC = isRow ? e.cs.minHeight : e.cs.minWidth;
			const maxC = isRow ? e.cs.maxHeight : e.cs.maxWidth;
			crossSize = clamp(crossSize, minC, maxC);

			let crossOffset = 0;
			const freeItemCross = lineCross - (crossSize + e.crossMargin);
			if (align === 'center') crossOffset = freeItemCross / 2;
			else if (align === 'flex-end') crossOffset = freeItemCross;

			const childW = isRow ? e.mainSize : crossSize;
			const childH = isRow ? crossSize : e.mainSize;

			const x = isRow
				? pad.left + mainPos + e.m.left
				: pad.left + crossPos + crossOffset + e.m.left;
			const y = isRow
				? pad.top + crossPos + crossOffset + e.m.top
				: pad.top + mainPos + e.m.top;

			e.child.item.x = Math.round(x);
			e.child.item.y = Math.round(y);

			if (e.child.layout?.display === 'grid') {
				layoutGrid(e.child, Math.round(childW), Math.round(childH));
			} else if (e.child.layout?.display === 'flex') {
				layoutFlex(e.child, Math.round(childW), Math.round(childH));
			} else {
				const w = Math.ceil(childW);
				const h = Math.ceil(childH);
				e.child.item.width = w;
				e.child.item.height = h;
				// Recurse in case a non-flex element contains a nested flex container.
				for (const grand of e.child.children) {
					layoutSubtree(grand, w, h, false);
				}
			}

			mainPos += e.mainSize + e.mainMargin + mainGap + extraMainGap;
		}

		crossPos += lineCross + crossGap + extraCrossGap;
	}

	const totalCrossEnd = Math.max(0, crossPos - crossGap);
	const contentW = (isRow ? maxMainEnd : totalCrossEnd) + pad.left + pad.right;
	const contentH = (isRow ? totalCrossEnd : maxMainEnd) + pad.top + pad.bottom;
	updateScrollMetrics(node, boxW, boxH, contentW, contentH);
	layoutAbsoluteChildren(node, boxW, boxH);
}

function layoutSubtree(node, availW, availH, isRootChild) {
	if (node.type !== 'element') return;
	const s = node.layout;

	if (s?.display === 'grid') {
		const size = measure(node, availW, availH);
		const m = margins(node);
		if (isRootChild && (m.left || m.top)) {
			node.item.x = m.left;
			node.item.y = m.top;
		}
		layoutGrid(node, Math.round(size.width), Math.round(size.height));
		return;
	}

	if (s?.display === 'flex') {
		const size = measure(node, availW, availH);
		const m = margins(node);
		if (isRootChild && (m.left || m.top)) {
			node.item.x = m.left;
			node.item.y = m.top;
		}
		layoutFlex(node, Math.round(size.width), Math.round(size.height));
		return;
	}

	// Non-flex element: keep native QML layout, but still lay out any flex/grid descendants.
	const w = node.item.width || availW;
	const h = node.item.height || availH;
	layoutAbsoluteChildren(node, w, h);
	for (const child of node.children) {
		if (!isAbsoluteChild(child)) layoutSubtree(child, w, h, false);
	}
}
