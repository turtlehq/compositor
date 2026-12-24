// Pure-JS CSS Flexbox & Grid layout engine for Qt Quick items.
//
// Any element with `layout.display === 'flex'` or `'grid'` lays out its flow
// children by computing x, y, width, and height in JS and writing them to the
// QML items. Non-flex/non-grid subtrees keep native QML positioning untouched.

const roots = new Map();
const resizeListeners = new Set();
let lastViewportWidth = 560;
let scheduled = false;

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
	if (stage && stage.width > 0) lastViewportWidth = stage.width;
	roots.set(root, { stage, onResize });
	scheduleLayout();
}

export function unregisterRoot(root) {
	const entry = roots.get(root);
	if (!entry) return;
	if (entry.stage && typeof entry.stage.widthChanged?.disconnect === 'function') {
		entry.stage.widthChanged.disconnect(entry.onResize);
		entry.stage.heightChanged.disconnect(entry.onResize);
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
	for (const root of roots.keys()) {
		const stage = root.item;
		if (!stage) continue;
		const stageW = stage.width || 0;
		const stageH = stage.height || 0;
		if (stageW <= 0 && stageH <= 0) continue;
		for (const child of root.children) {
			layoutSubtree(child, stageW, stageH, true);
		}
	}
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

function clamp(val, min, max) {
	if (min != null && val < min) val = min;
	if (max != null && val > max) val = max;
	return val;
}

function resolveDim(spec, avail) {
	if (typeof spec === 'number') return spec;
	if (spec === 'full' && avail != null) return avail;
	return null;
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

function measure(node, availW, availH) {
	const s = node.layout ?? {};
	const wSpec = explicitDim(node, 'width');
	const hSpec = explicitDim(node, 'height');

	let w = resolveDim(wSpec, availW);
	let h = resolveDim(hSpec, availH);

	if (w !== null) w = clamp(w, s.minWidth, s.maxWidth);
	if (h !== null) h = clamp(h, s.minHeight, s.maxHeight);
	[w, h] = applyAspectRatio(w, h, s);

	if (w !== null && h !== null) return { width: w, height: h };

	if (s.display === 'grid') {
		const pad = paddings(node);
		const cols = Math.max(1, s.gridCols ?? 1);
		const colGap = s.columnGap ?? s.gap ?? 0;
		const rowGap = s.rowGap ?? s.gap ?? 0;
		const children = node.children.filter(isFlowChild);
		const innerW = w !== null
			? Math.max(0, w - pad.left - pad.right)
			: (availW != null ? Math.max(0, availW - pad.left - pad.right) : null);

		let colW;
		if (innerW !== null) {
			colW = Math.max(0, (innerW - (cols - 1) * colGap) / cols);
		} else {
			let maxChildW = 0;
			for (const child of children) {
				const cm = measure(child, null, null);
				if (cm.width > maxChildW) maxChildW = cm.width;
			}
			colW = maxChildW;
		}

		let col = 0;
		let rowH = 0;
		let totalH = 0;
		let rowCount = 0;
		for (const child of children) {
			const cs = child.layout ?? {};
			const m = margins(child);
			const span = cs.colSpan === 'full' ? cols : Math.min(cols, Math.max(1, cs.colSpan ?? 1));
			if (col > 0 && col + span > cols) {
				totalH += (rowCount > 0 ? rowGap : 0) + rowH;
				rowCount++;
				col = 0;
				rowH = 0;
			}
			const cellW = Math.max(0, span * colW + (span - 1) * colGap - m.left - m.right);
			const cm = measure(child, cellW, null);
			let ch = cm.height;
			if (cs.aspectRatio && explicitDim(child, 'height') == null) {
				ch = clamp(cellW / cs.aspectRatio, cs.minHeight, cs.maxHeight);
			}
			const outerH = ch + m.top + m.bottom;
			if (outerH > rowH) rowH = outerH;
			col += span;
		}
		if (col > 0) {
			totalH += (rowCount > 0 ? rowGap : 0) + rowH;
		}

		const contentW = cols * colW + (cols - 1) * colGap;
		if (w === null) w = clamp(contentW + pad.left + pad.right, s.minWidth, s.maxWidth);
		if (h === null) h = clamp(totalH + pad.top + pad.bottom, s.minHeight, s.maxHeight);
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
		let lineMain = 0;
		let lineCross = 0;
		let totalMain = 0;
		let totalCross = 0;
		let lineCount = 0;
		let itemsInLine = 0;

		for (const child of children) {
			const m = margins(child);
			const cm = measure(child, innerAvailW, innerAvailH);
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
		if (w === null) w = clamp(contentW + pad.left + pad.right, s.minWidth, s.maxWidth);
		if (h === null) h = clamp(contentH + pad.top + pad.bottom, s.minHeight, s.maxHeight);
		[w, h] = applyAspectRatio(w, h, s);
		return { width: w, height: h };
	}

	// Non-flex leaf (Text, Rectangle, Image, etc.)
	const item = node.item;
	const intrinsicW = item.implicitWidth > 0 ? item.implicitWidth : (item.width || 0);
	const intrinsicH = item.implicitHeight > 0 ? item.implicitHeight : (item.height || 0);

	if (w === null) w = clamp(intrinsicW, s.minWidth, s.maxWidth);
	if (h === null) h = clamp(intrinsicH, s.minHeight, s.maxHeight);
	[w, h] = applyAspectRatio(w, h, s);
	return { width: w, height: h };
}

function layoutGrid(node, boxW, boxH) {
	const s = node.layout ?? {};
	node.item.width = boxW;
	node.item.height = boxH;

	const pad = paddings(node);
	const innerW = Math.max(0, boxW - pad.left - pad.right);
	const cols = Math.max(1, s.gridCols ?? 1);
	const colGap = s.columnGap ?? s.gap ?? 0;
	const rowGap = s.rowGap ?? s.gap ?? 0;
	const alignItems = s.alignItems ?? 'stretch';
	const colW = Math.max(0, (innerW - (cols - 1) * colGap) / cols);

	const flowChildren = node.children.filter(isFlowChild);
	if (flowChildren.length === 0) return;

	// Group items into grid rows respecting col-span.
	const rows = [];
	let currentRow = [];
	let col = 0;

	for (const child of flowChildren) {
		const cs = child.layout ?? {};
		const m = margins(child);
		const span = cs.colSpan === 'full' ? cols : Math.min(cols, Math.max(1, cs.colSpan ?? 1));
		if (col > 0 && col + span > cols) {
			rows.push(currentRow);
			currentRow = [];
			col = 0;
		}
		const cellW = Math.max(0, span * colW + (span - 1) * colGap - m.left - m.right);
		const cm = measure(child, cellW, null);
		if (cs.aspectRatio && explicitDim(child, 'height') == null) {
			cm.height = clamp(cellW / cs.aspectRatio, cs.minHeight, cs.maxHeight);
		}
		currentRow.push({ child, cs, m, col, span, cellW, measured: cm });
		col += span;
	}
	if (currentRow.length > 0) rows.push(currentRow);

	let yCursor = pad.top;
	for (const row of rows) {
		let rowH = 0;
		for (const item of row) {
			const h = item.measured.height + item.m.top + item.m.bottom;
			if (h > rowH) rowH = h;
		}

		for (const item of row) {
			const align = item.cs.alignSelf && item.cs.alignSelf !== 'auto' ? item.cs.alignSelf : alignItems;
			const hSpec = explicitDim(item.child, 'height');
			let childH = item.measured.height;
			if (align === 'stretch' && hSpec == null && !item.cs.aspectRatio) {
				childH = Math.max(0, rowH - item.m.top - item.m.bottom);
			}
			const freeY = rowH - (childH + item.m.top + item.m.bottom);
			let yOff = 0;
			if (align === 'center') yOff = freeY / 2;
			else if (align === 'flex-end') yOff = freeY;

			const x = pad.left + item.col * (colW + colGap) + item.m.left;
			const y = yCursor + yOff + item.m.top;
			const cw = Math.round(item.cellW);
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

		yCursor += rowH + rowGap;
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

	const flowChildren = node.children.filter(isFlowChild);
	if (flowChildren.length === 0) return;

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
	const lineMeta = lines.map((line) => {
		const gaps = Math.max(0, line.length - 1) * mainGap;
		let usedMain = gaps;
		let totalGrow = 0;
		let totalShrinkWeight = 0;

		for (const e of line) {
			usedMain += e.baseMain + e.mainMargin;
			totalGrow += e.grow;
			totalShrinkWeight += e.shrink * Math.max(1, e.baseMain);
		}

		const freeMain = innerMain - usedMain;
		if (freeMain > 0 && totalGrow > 0) {
			for (const e of line) {
				if (e.grow > 0) {
					e.mainSize = e.baseMain + (freeMain * e.grow) / totalGrow;
				}
			}
		} else if (freeMain < 0 && totalShrinkWeight > 0) {
			for (const e of line) {
				if (e.shrink > 0) {
					const weight = e.shrink * Math.max(1, e.baseMain);
					e.mainSize = Math.max(0, e.baseMain + (freeMain * weight) / totalShrinkWeight);
				}
			}
		}

		// Clamp resolved main size by min/max constraints.
		for (const e of line) {
			const minM = isRow ? e.cs.minWidth : e.cs.minHeight;
			const maxM = isRow ? e.cs.maxWidth : e.cs.maxHeight;
			e.mainSize = clamp(e.mainSize, minM, maxM);
		}

		let lineCross = 0;
		for (const e of line) {
			const c = e.baseCross + e.crossMargin;
			if (c > lineCross) lineCross = c;
		}

		return { line, lineCross };
	});

	// Single-line containers give the line the full innerCross (matches CSS Flexbox).
	if (!wrap && lineMeta.length === 1) {
		lineMeta[0].lineCross = innerCross;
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
	for (const { line, lineCross } of lineMeta) {
		const ordered = isReverse ? [...line].reverse() : line;
		const gaps = Math.max(0, ordered.length - 1) * mainGap;
		let lineUsed = gaps;
		for (const e of ordered) lineUsed += e.mainSize + e.mainMargin;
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
	for (const child of node.children) {
		layoutSubtree(child, w, h, false);
	}
}
