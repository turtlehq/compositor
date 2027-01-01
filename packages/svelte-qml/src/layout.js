// Pure-JS CSS Flexbox & Grid layout engine for Qt Quick items.
//
// Any element with `layout.display === 'flex'` or `'grid'` lays out its flow
// children by computing x, y, width, and height in JS and writing them to the
// QML items. A plain <box>, <view>, <button> or <scroll> lays out as a CSS
// block. Raw QML types (<rectangle>, <column>, ...) keep native positioning.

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

/** Walk mounted app roots (for global hover refresh, etc.). */
export function forEachLayoutRoot(fn) {
	for (const root of roots.keys()) fn(root);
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

/** Lay out again soon. Pass the node that changed, or nothing if anything may have. */
export function scheduleLayout(node) {
	if (node) invalidate(node);
	else epoch++;
	if (scheduled) return;
	scheduled = true;
	queueMicrotask(() => {
		scheduled = false;
		runLayout();
	});
}

/** Lay out now, trusting nothing kept from before. */
export function flushLayout() {
	epoch++;
	layoutRoots();
	for (const fn of layoutFlushListeners) fn();
}

function runLayout() {
	pass++;
	inPass = true;
	try {
		layoutRoots();
	} finally {
		inPass = false;
	}
	for (const fn of layoutFlushListeners) fn();
}

function layoutRoots() {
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
			else if (isAbsoluteChild(child)) positionAbsoluteChild(child, stageW, stageH, { left: 0, top: 0 });
			else layoutSubtree(child, stageW, stageH, true);
		}
	}
}

function isFlowChild(node) {
	if (node.type !== 'element') return false;
	// Portals paint on the stage overlay; they must not steal flex space from
	// their logical parent (Toast viewport, Tooltip content, Dialog, and so on).
	if (node.isPortal) return false;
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
	layoutBox(node, w, h);
}

// Give a measured element its final size and lay out what is inside it.
function layoutBox(node, w, h) {
	const laid = node.laid;
	if (laid && laid.epoch === epoch && laid.w === w && laid.h === h) return;
	const outer = unsettled;
	unsettled = !SETTLED_TAGS.has(node.name);
	placeBox(node, w, h);
	node.laid = unsettled || !inPass ? null : { w, h, epoch };
	unsettled ||= outer;
}

function placeBox(node, w, h) {
	const display = node.layout?.display;
	if (display === 'grid') {
		layoutGrid(node, Math.round(w), Math.round(h));
	} else if (display === 'flex') {
		layoutFlex(node, Math.round(w), Math.round(h));
	} else if (isBlock(node)) {
		layoutBlock(node, Math.round(w), Math.round(h));
	} else {
		// Round leaves up, so text never loses its last pixel and elides.
		const leafW = Math.ceil(w);
		const leafH = Math.ceil(h);
		node.item.width = leafW;
		node.item.height = leafH;
		// A box with nothing but absolute children comes here too.
		layoutAbsoluteChildren(node, leafW, leafH);
		for (const child of node.children) {
			if (!isAbsoluteChild(child)) layoutSubtree(child, leafW, leafH, false);
		}
	}
}

function orderedFlowChildren(node) {
	const flow = node.children.filter(isFlowChild);
	if (flow.length <= 1) return flow;
	// The attribute is for a component that sorts what is in it, such as Command.
	const orderOf = (c) => c.attributes?.order ?? c.layout?.order ?? 0;
	if (!flow.some(orderOf)) return flow;
	return flow
		.map((c, idx) => ({ c, order: orderOf(c), idx }))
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

function positionAbsoluteChild(child, boxW, boxH, start = { left: 0, top: 0 }) {
	const cs = child.layout ?? {};
	const m = margins(child);
	const wSpec = explicitDim(child, 'width');
	const hSpec = explicitDim(child, 'height');
	// Without a height of its own it is as tall as its content, also in a box that is lower.
	const measured = measure(child, boxW, hSpec == null ? null : boxH);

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

	// `left-1/2` is of the box it is placed in.
	const part = (side, size) => cs[side] ?? (cs[`${side}Part`] != null ? cs[`${side}Part`] * size : null);
	const [left, right] = [part('left', boxW), part('right', boxW)];
	const [top, bottom] = [part('top', boxH), part('bottom', boxH)];

	let x = m.left;
	if (left !== null) x = left + m.left;
	else if (right !== null) x = boxW - right - cw - m.right;

	let y = m.top;
	if (top !== null) y = top + m.top;
	else if (bottom !== null) y = boxH - bottom - ch - m.bottom;

	// An x or y attribute wins over the classes, like the inline style on web.
	const { x: ownX, y: ownY } = child.attributes;
	if (typeof ownX === 'number') x = ownX + m.left;
	if (typeof ownY === 'number') y = ownY + m.top;

	child.item.x = Math.round(start.left + x);
	child.item.y = Math.round(start.top + y);
	const rw = Math.round(cw);
	const rh = Math.round(ch);

	layoutBox(child, rw, rh);
}

function layoutAbsoluteChildren(node, outerW, outerH) {
	// Placed against the inside of the border.
	const b = borders(node);
	const boxW = Math.max(0, outerW - b.left - b.right);
	const boxH = Math.max(0, outerH - b.top - b.bottom);
	const start = node.scrollView ? { left: 0, top: 0 } : b;
	for (const child of node.children) {
		if (!isAbsoluteChild(child)) continue;
		positionAbsoluteChild(child, boxW, boxH, start);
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

// Borders take up space, as in CSS. A box styled inline only has its item's border.
function borders(node) {
	const s = node.layout;
	const all = s?.borderWidth ?? (BLOCK_TAGS.has(node.name) ? node.item.border?.width : 0) ?? 0;
	const side = s?.sideBorders;
	return { top: side?.t ?? all, right: side?.r ?? all, bottom: side?.b ?? all, left: side?.l ?? all };
}

// The space between a box's edge and its content: border plus padding.
export function paddings(node) {
	const s = node.layout;
	const b = borders(node);
	return {
		top: b.top + (s?.paddingTop ?? 0),
		right: b.right + (s?.paddingRight ?? 0),
		bottom: b.bottom + (s?.paddingBottom ?? 0),
		left: b.left + (s?.paddingLeft ?? 0)
	};
}

// Where the content starts, in the coordinates of the item that holds the
// children. A scroll view already sits inside the border.
function contentStart(node, pad) {
	if (!node.scrollView) return pad;
	const b = borders(node);
	return { left: pad.left - b.left, top: pad.top - b.top };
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
//
// Measurements are kept until something under the node changes (`invalidate`),
// so a word added to one message doesn't re-measure the others.
let pass = 0;
let inPass = false;
let epoch = 0; // Bumped to distrust everything kept so far.
let unsettled = false; // Whether what was just measured can resize by itself.

// Their size only changes through this renderer. Images, inputs and raw QML
// types can change on their own, so those hold for a single pass.
const SETTLED_TAGS = new Set(['box', 'label', 'view', 'button', 'scroll', 'text', 'icon', 'divider']);

const SIZED_BY_LAYOUT = new Set(['box', 'label', 'view', 'button', 'scroll', 'text']);

/** Forget what is known about a node, everything in it and everything around it. */
function invalidate(node) {
	forget(node);
	for (let n = node.parent; n; n = n.parent) n.kept = n.laid = n.ownHeight = null;
}

function forget(node) {
	node.kept = node.laid = node.ownHeight = null;
	if (node.children) for (const child of node.children) forget(child);
}

/** Whether the height on offer can only matter to this node by being too small. */
function takesOwnHeight(node) {
	if (node.ownHeight != null) return node.ownHeight;
	const s = node.layout ?? {};
	const fixed = (v) => v == null || typeof v === 'number';
	const column = s.display === 'flex' && (s.flexDirection === 'column' || s.flexDirection === 'column-reverse');
	let own = fixed(explicitDim(node, 'height')) && fixed(s.minHeight) && fixed(s.maxHeight);
	for (const child of node.children) {
		if (!own) break;
		if (child.type !== 'element') continue;
		if (column && (child.layout?.flexGrow || child.layout?.flexBasis != null)) own = false;
		else own = takesOwnHeight(child);
	}
	node.ownHeight = own;
	return own;
}

function measure(node, availW, availH, mode = null) {
	if (!inPass) return measureNow(node, availW, availH, mode);
	// More room than it needs changes nothing, so a growing chat doesn't
	// re-measure the messages that are done.
	if (availH != null && takesOwnHeight(node)) {
		const natural = measure(node, availW, null, mode);
		if (natural.height <= availH) return natural;
	}
	if (!node.kept || node.keptEpoch !== epoch || node.kept.length > 24) {
		node.kept = [];
		node.keptEpoch = epoch;
	}
	for (const k of node.kept) {
		if (k.availW === availW && k.availH === availH && k.mode === mode && (!k.unsettled || k.pass === pass)) {
			unsettled ||= k.unsettled;
			return { width: k.width, height: k.height };
		}
	}
	const outer = unsettled;
	unsettled = !SETTLED_TAGS.has(node.name);
	const { width, height } = measureNow(node, availW, availH, mode);
	node.kept = node.kept.filter((k) => !k.unsettled || k.pass === pass);
	node.kept.push({ availW, availH, mode, width, height, unsettled, pass });
	unsettled ||= outer;
	return { width, height };
}

function measureNow(node, availW, availH, mode) {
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
				childMode,
				// As in CSS, flex-1 has nothing to grow into while the column is as
				// tall as its content. It can still shrink to a max-height.
				isRow || h !== null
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

	if (isBlock(node)) {
		const pad = paddings(node);
		const outerW = w ?? availW;
		const innerW = outerW != null ? Math.max(0, outerW - pad.left - pad.right) : null;
		const { width, height } = blockLines(node, innerW, null, childMode);
		// An implicit size set on the box itself wins over its content.
		const contentW = node.item.implicitWidth > 0 ? node.item.implicitWidth : width + pad.left + pad.right;
		const contentH = node.item.implicitHeight > 0 ? node.item.implicitHeight : height + pad.top + pad.bottom;
		if (w === null) w = clamp(contentW, s.minWidth, s.maxWidth, availW);
		if (h === null) h = clamp(contentH, s.minHeight, s.maxHeight, availH);
		[w, h] = applyAspectRatio(w, h, s);
		return { width: w, height: h };
	}

	// Leaf (Text, Image, empty box, raw QML type)
	const item = node.item;
	// An empty box has no size of its own. Its item's size is only what the last
	// layout gave it, which would make the result depend on what came before.
	const sized = !SIZED_BY_LAYOUT.has(node.name);
	const intrinsicW = item.implicitWidth > 0 ? item.implicitWidth : (sized && item.width) || 0;

	if (node.name === 'text' && item.wrapMode) {
		// Take the natural width, or wrap at the space there is. Rounded up,
		// because a fraction less than the natural width adds a line.
		const fit = Math.ceil(availW != null ? Math.min(intrinsicW, availW) : intrinsicW);
		if (w === null) w = clamp(fit, s.minWidth, s.maxWidth, availW);
		// Qt works out the wrapped height as soon as the width is set.
		if (h === null && item.width !== Math.ceil(w)) {
			item.width = Math.ceil(w);
			// This may not be its final width, so it has to be placed again.
			for (let n = node; n; n = n.parent) n.laid = null;
		}
	}

	// Its 1px would otherwise only exist as item.height, and be lost once squeezed.
	const ownH = node.name === 'divider' ? 1 : mode || !sized ? 0 : item.height || 0;
	const intrinsicH = item.implicitHeight > 0 ? item.implicitHeight : ownH;

	if (w === null) w = clamp(intrinsicW, s.minWidth, s.maxWidth, availW);
	if (h === null) h = clamp(intrinsicH, s.minHeight, s.maxHeight, availH);
	[w, h] = applyAspectRatio(w, h, s);
	return { width: w, height: h };
}

const BLOCK_TAGS = new Set(['box', 'label', 'view', 'button', 'scroll']);
// Children that share a line inside a block; anything else takes a full line.
const INLINE_TAGS = new Set(['text', 'label', 'button', 'icon', 'image', 'input', 'textarea', 'svg']);

// Children placed by an explicit x or y stay where they were put.
function blockFlowChildren(node) {
	return node.children.filter(
		(c) => isFlowChild(c) && typeof c.attributes.x !== 'number' && typeof c.attributes.y !== 'number'
	);
}

function isBlock(node) {
	return !node.layout?.display && BLOCK_TAGS.has(node.name) && blockFlowChildren(node).length > 0;
}

// On web a line of text in a plain box is as tall as the page's own font: 16px on
// a 24px line, whose baseline is 18px down. Smaller text sits on that baseline.
const STRUT = { above: 18, below: 6 };

// How far an inline child reaches above the baseline. Anything but text is
// centered a little above it, like Tailwind's vertical-align: middle.
function aboveBaseline(child, height) {
	if (child.name === 'text') return child.item.baselineOffset ?? height;
	return height / 2 + 4;
}

// `flex` and `grid` put a button or a label on a line of its own, as in CSS.
function isInline({ name, layout }) {
	const own = layout?.display === 'flex' || layout?.display === 'grid';
	return INLINE_TAGS.has(name) && (!own || Boolean(layout.inline));
}

// `innerH` is only given when the box has a height of its own. As in CSS, just
// children with a percentage height look at it; the rest may overflow.
function blockLines(node, innerW, innerH, mode) {
	const lines = [];
	let line = null;
	for (const child of blockFlowChildren(node)) {
		const m = margins(child);
		const inline = isInline(child);
		const room = innerW != null ? Math.max(0, innerW - m.left - m.right) : null;
		const hSpec = explicitDim(child, 'height');
		const size = measure(child, room, hSpec === null || typeof hSpec === 'number' ? null : innerH, mode);
		const w = inline && room !== null ? Math.min(size.width, room) : size.width;
		const outerW = w + m.left + m.right;
		const outerH = size.height + m.top + m.bottom;
		if (!inline || !line?.inline || (innerW != null && line.width + outerW > innerW)) {
			line = { inline, width: 0, above: inline ? STRUT.above : 0, below: inline ? STRUT.below : 0, items: [] };
			lines.push(line);
		}
		const above = inline ? m.top + aboveBaseline(child, size.height) : outerH;
		line.items.push({ child, m, room, w, h: size.height, outerW, above });
		line.width += outerW;
		line.above = Math.max(line.above, above);
		line.below = Math.max(line.below, outerH - above);
	}
	for (const l of lines) l.height = l.above + l.below;
	return {
		lines,
		width: lines.reduce((max, l) => Math.max(max, l.width), 0),
		height: lines.reduce((sum, l) => sum + l.height, 0)
	};
}

function layoutBlock(node, boxW, boxH) {
	node.item.width = boxW;
	node.item.height = boxH;

	const pad = paddings(node);
	const innerW = Math.max(0, boxW - pad.left - pad.right);
	const innerH = Math.max(0, boxH - pad.top - pad.bottom);
	let content = blockLines(node, innerW, null);
	// Set explicitly, or stretched or squeezed by the parent.
	if (explicitDim(node, 'height') !== null || Math.abs(content.height - innerH) >= 1) {
		content = blockLines(node, innerW, innerH);
	}
	const { lines, width, height } = content;
	// Browsers center a button's content on both axes.
	const centered = node.name === 'button';

	const start = contentStart(node, pad);
	let y = start.top + (centered ? Math.max(0, innerH - height) / 2 : 0);
	for (const line of lines) {
		let x = start.left + (centered ? Math.max(0, innerW - line.width) / 2 : 0);
		for (const { child, m, room, w, h, outerW, above } of line.items) {
			const cs = child.layout ?? {};
			// A button there is still no wider than what is in it.
			const fills = !line.inline && child.name !== 'button' && explicitDim(child, 'width') === null;
			child.item.x = Math.round(x + m.left);
			child.item.y = Math.round(y + line.above - above + m.top);
			layoutBox(child, fills ? clamp(room, cs.minWidth, cs.maxWidth, room) : w, h);
			x += outerW;
		}
		y += line.height;
	}

	updateScrollMetrics(node, boxW, boxH, width + pad.left + pad.right, height + pad.top + pad.bottom);
	layoutAbsoluteChildren(node, boxW, boxH);
	const flow = new Set(blockFlowChildren(node));
	for (const child of node.children) {
		if (!flow.has(child) && !isAbsoluteChild(child)) layoutSubtree(child, boxW, boxH, false);
	}
}

function updateScrollMetrics(node, boxW, boxH, contentW, contentH) {
	if (!node.scrollView) return;
	const s = node.layout ?? {};
	// The view sits inside the border, so content never scrolls over it.
	const b = borders(node);
	if (node.scrollView.anchors) {
		node.scrollView.anchors.leftMargin = b.left;
		node.scrollView.anchors.rightMargin = b.right;
		node.scrollView.anchors.topMargin = b.top;
		node.scrollView.anchors.bottomMargin = b.bottom;
	}
	node.scrollView.contentWidth = Math.round(Math.max(boxW, contentW) - b.left - b.right);
	node.scrollView.contentHeight = Math.round(Math.max(boxH, contentH) - b.top - b.bottom);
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

	const start = contentStart(node, pad);
	const rowY = new Array(maxRow).fill(start.top);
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

		const x = start.left + item.col * (colW + colGap) + item.m.left + xOff;
		const y = rowY[item.row] + yOff + item.m.top;
		const cw = Math.round(childW);
		const ch = Math.round(childH);

		item.child.item.x = Math.round(x);
		item.child.item.y = Math.round(y);

		layoutBox(item.child, cw, ch);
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
function measureFlexSingleLine(children, innerMain, innerCross, isRow, mainGap, childMode, canGrow = true) {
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
		// flex-1 starts from 0% of the line, which is its content if the line has no size yet.
		if (typeof basis === 'number' && (canGrow || basis > 0)) baseMain = basis;
		return { child, cs, mainMargin, crossMargin, grow, shrink, baseMain };
	});

	const line = entries.map((e) => ({ ...e, mainSize: e.baseMain }));
	const gaps = Math.max(0, line.length - 1) * mainGap;
	const limit = (e, size) => Math.max(0, size);
	resolveFlexibleLengths(line, innerMain, gaps, true, limit, canGrow);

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
function resolveFlexibleLengths(line, innerMain, gaps, canShrink, limit, canGrow = true) {
	let hypothetical = gaps;
	for (const e of line) {
		e.mainSize = limit(e, e.baseMain);
		hypothetical += e.mainSize + e.mainMargin;
	}
	const growing = hypothetical < innerMain;
	if (growing ? !canGrow : !canShrink) return;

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
		// Along an axis that scrolls there is no limit to fit into, or a column
		// taller than the view would be measured as squeezed to it. Percentage
		// heights still resolve against the view.
		const unbounded = !isRow && s.scrollY && typeof explicitDim(child, 'height') !== 'string';
		const measured = measure(child, innerW, unbounded ? null : innerH);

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

	// A single line takes the container's cross size. A row never goes below its
	// content height; a column keeps its width, so a wide child can't widen the
	// others, unless it scrolls sideways.
	if (!wrap && lineMeta.length === 1) {
		const content = isRow || s.scrollX ? lineMeta[0].lineCross : 0;
		lineMeta[0].lineCross = Math.max(content, innerCross);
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
	const start = contentStart(node, pad);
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
				? start.left + mainPos + e.m.left
				: start.left + crossPos + crossOffset + e.m.left;
			const y = isRow
				? start.top + crossPos + crossOffset + e.m.top
				: start.top + mainPos + e.m.top;

			e.child.item.x = Math.round(x);
			e.child.item.y = Math.round(y);

			layoutBox(e.child, childW, childH);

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

// A column at the top of the page has the window to grow into, also without h-full.
function fillsWindow(node) {
	return (
		(node.layout.flexDirection ?? 'row').startsWith('column') &&
		explicitDim(node, 'height') === null &&
		node.children.some((child) => isFlowChild(child) && child.layout?.flexGrow > 0)
	);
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
		layoutFlex(node, Math.round(size.width), Math.round(isRootChild && fillsWindow(node) ? clamp(availH, s.minHeight, s.maxHeight, availH) : size.height));
		return;
	}

	const onlyAbsolute = BLOCK_TAGS.has(node.name) && !s?.display && node.children.some(isAbsoluteChild);
	if (isBlock(node) || onlyAbsolute) {
		const size = measure(node, availW, availH);
		const m = margins(node);
		if (isRootChild && (m.left || m.top)) {
			node.item.x = m.left;
			node.item.y = m.top;
		}
		const w = explicitDim(node, 'width') === null ? availW : size.width;
		layoutBlock(node, Math.round(w), Math.round(size.height));
		return;
	}

	// Leaf or raw QML type: keep native positioning, but lay out what is inside.
	const w = node.item.width || availW;
	const h = node.item.height || availH;
	layoutAbsoluteChildren(node, w, h);
	for (const child of node.children) {
		if (!isAbsoluteChild(child)) layoutSubtree(child, w, h, false);
	}
}
