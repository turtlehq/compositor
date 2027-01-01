// Selecting and copying text, inside `select-text`.
//
// Qt's Text can't be selected. Its TextEdit can, but has no line height or
// truncation. Both break lines in the same places, so <text> stays a Text, and
// a hidden TextEdit, made when a selection reaches that text, says which letter
// is where. The highlight is drawn here, behind the letters.
//
// Presses come from a handler that only listens. It never hears a press that a
// button, an input, a scrollbar or anything clickable takes, so those work as if
// this weren't here, and a selection can't start on them.
//
// A finger scrolls, so it selects by holding first. That selection has two
// handles to adjust it, and a Copy button.

import { getThemeToken } from './css-vars.js';
import { selectionColor } from './theme/colors.js';
import { onThemeChange } from './theme/theme.js';

const TOOLS = `import QtQuick
Item {
	id: tools
	property bool overText: false
	property color primary: "#3b82f6"
	property alias scrolling: scroll.running
	signal down(real x, real y, bool shift)
	signal moved(real x, real y)
	signal up()
	signal hovered(real x, real y)
	signal scrollTick()

	readonly property int clickInterval: Qt.styleHints.mouseDoubleClickInterval
	property PointHandler press: PointHandler {
		parent: tools.parent
		acceptedDevices: PointerDevice.Mouse | PointerDevice.TouchPad
		acceptedButtons: Qt.LeftButton
		onActiveChanged: active
			? tools.down(point.position.x, point.position.y, (point.modifiers & Qt.ShiftModifier) !== 0)
			: tools.up()
		onPointChanged: if (active) tools.moved(point.position.x, point.position.y)
	}
	property HoverHandler hover: HoverHandler {
		parent: tools.parent
		acceptedDevices: PointerDevice.Mouse | PointerDevice.TouchPad
		cursorShape: tools.overText ? Qt.IBeamCursor : Qt.ArrowCursor
		onPointChanged: tools.hovered(point.position.x, point.position.y)
	}
	// ── Touch ──
	property color primaryText: "#ffffff"
	property color menuColor: "#171717"
	property color menuText: "#fafafa"
	property color menuBorder: "#404040"
	property bool copied: false
	property alias holding: hold.running
	property alias startHandle: startHandle
	property alias endHandle: endHandle
	property alias menu: menu
	signal touched(real x, real y)
	signal touchMoved(real x, real y)
	signal lifted()
	signal held()
	signal grabbed(bool start, real x, real y)
	signal handleMoved(real x, real y)
	signal dropped()
	signal copyPressed()
	signal wholePressed()
	signal copyShown()
	property PointHandler touch: PointHandler {
		parent: tools.parent
		acceptedDevices: PointerDevice.TouchScreen
		onActiveChanged: active ? tools.touched(point.position.x, point.position.y) : tools.lifted()
		onPointChanged: if (active) tools.touchMoved(point.position.x, point.position.y)
	}
	Timer { id: hold; interval: Qt.styleHints.mousePressAndHoldInterval > 0 ? Math.min(500, Qt.styleHints.mousePressAndHoldInterval) : 500; onTriggered: tools.held() }
	Timer { interval: 900; running: tools.copied; onTriggered: { tools.copied = false; tools.copyShown() } }

	// A line at one end of the selection with a knob to hold. x and y are the
	// middle of the knob's edge of that line.
	component Handle: Item {
		id: handle
		required property bool start
		property real line: 20
		parent: tools.parent
		z: 20000
		visible: false
		Rectangle { x: -1; y: handle.start ? 0 : -handle.line; width: 2; height: handle.line; color: tools.primary }
		Rectangle { x: -8; y: handle.start ? -15 : -1; width: 16; height: 16; radius: 8; color: tools.primary; border.width: 1; border.color: Qt.alpha(tools.primaryText, 0.5) }
		MouseArea {
			x: -22; y: handle.start ? -34 : -10; width: 44; height: 44
			preventStealing: true
			function at(mouse) { return mapToItem(tools.parent, mouse.x, mouse.y) }
			onPressed: (mouse) => { const p = at(mouse); tools.grabbed(handle.start, p.x, p.y) }
			onPositionChanged: (mouse) => { const p = at(mouse); tools.handleMoved(p.x, p.y) }
			onReleased: tools.dropped()
			onCanceled: tools.dropped()
		}
	}
	Handle { id: startHandle; objectName: "select-start"; start: true }
	Handle { id: endHandle; objectName: "select-end"; start: false }

	component Action: Item {
		id: action
		property string label
		signal pressed()
		width: name.implicitWidth + 34
		height: 44
		Accessible.role: Accessible.Button
		Accessible.name: label
		Accessible.onPressAction: pressed()
		Text { id: name; anchors.centerIn: parent; text: action.label; color: tools.menuText; font.pixelSize: 15; font.weight: Font.DemiBold }
		MouseArea { anchors.fill: parent; onClicked: action.pressed() }
	}
	Rectangle {
		id: menu
		objectName: "select-menu"
		parent: tools.parent
		z: 20001
		visible: false
		width: actions.width
		height: 44
		radius: 14
		color: tools.menuColor
		border.width: 1
		border.color: tools.menuBorder
		Row {
			id: actions
			Action { objectName: "select-copy"; label: tools.copied ? "Copied" : "Copy"; onPressed: if (!tools.copied) tools.copyPressed() }
			Rectangle { visible: !tools.copied; width: 1; height: 44; color: tools.menuBorder }
			Action { objectName: "select-whole"; visible: !tools.copied; label: "Whole text"; onPressed: tools.wholePressed() }
		}
	}

	Timer { id: scroll; interval: 16; repeat: true; onTriggered: tools.scrollTick() }

	Component { id: edit; TextEdit { visible: false; readOnly: true } }
	Component { id: mark; Rectangle { z: -1; color: Qt.alpha(tools.primary, 0.35) } }
	function newEdit() { return edit.createObject(tools) }
	function newMark(item) { return mark.createObject(item) }

	// Not a TextEdit: that copies HTML too, and Qt on Android then pastes nothing.
	TextInput { id: clipboard; visible: false }
	function copy(text) {
		clipboard.text = text
		clipboard.selectAll()
		clipboard.copy()
		clipboard.text = ""
	}
}`;

let root = null;
let stage = null;
let tools = null;
let wanted = false; // whether any class asked for selection
let anchor = null; // what the press picked: { start, end }, each { node, at }
let selected = null; // the same, for the whole selection
let mode = 'letter';
let dragging = false;
let byTouch = false; // whether to show the handles and the Copy button
let finger = null; // a touch that hasn't become a selection: { x, y, moved }
let grip = { x: 0, y: 0 }; // from the finger on a handle to the line it moves
let views = []; // every <scroll> around the ends of a touch selection
let pointer = { x: 0, y: 0 };
let lastPress = { time: 0, x: 0, y: 0, count: 0 };
let known = { time: 0, list: [] };
let refreshing = false;
let stopTheme = null;
const helpers = new Map(); // text element -> its hidden TextEdit, lines and marks

/** Follow presses in the app under `rootNode`, once a class asks for it. */
export function watchSelection(rootNode, stageItem) {
	root = rootNode;
	stage = stageItem;
	if (wanted) makeTools();
	return () => {
		clearSelection();
		stopTheme?.();
		tools?.destroy();
		tools = root = stage = stopTheme = null;
		wanted = false;
	};
}

/** Called for `select-text` and `select-all`. An app without them has no handlers. */
export function enableSelection() {
	if (wanted) return;
	wanted = true;
	if (stage) makeTools();
}

function makeTools() {
	tools = Qt.createQmlObject(TOOLS, stage, 'svelte-qml:selection');
	const color = () => {
		tools.primary = selectionColor(getThemeToken('--color-primary'), getThemeToken('--color-blue'));
		tools.primaryText = getThemeToken('--color-primary-foreground');
		tools.menuColor = getThemeToken('--color-popover');
		tools.menuText = getThemeToken('--color-popover-foreground');
		tools.menuBorder = getThemeToken('--color-border');
	};
	color();
	stopTheme = onThemeChange(color);
	tools.down.connect(press);
	tools.moved.connect((x, y) => {
		if (dragging) drag(x, y);
	});
	tools.up.connect(() => {
		dragging = false;
		tools.scrolling = false;
	});
	tools.hovered.connect((x, y) => {
		if (!tools) return; // Qt can still send one just after the app stops.
		const node = nodeAt(x, y);
		tools.overText = node?.name === 'text' && selectable(node) !== null;
	});
	tools.scrollTick.connect(scrollToPointer);
	tools.touched.connect((x, y) => {
		finger = { x, y, moved: false };
		tools.holding = selectable(nodeAt(x, y)) !== null;
	});
	tools.touchMoved.connect((x, y) => {
		if (dragging) return drag(x, y);
		if (!finger || Math.hypot(x - finger.x, y - finger.y) < 10) return;
		finger.moved = true;
		tools.holding = false;
	});
	tools.held.connect(startHolding);
	tools.lifted.connect(() => {
		tools.holding = false;
		if (dragging) endTouchDrag();
		else if (finger && !finger.moved) clearSelection(); // a tap
		finger = null;
	});
	tools.grabbed.connect(grabHandle);
	tools.handleMoved.connect((x, y) => {
		if (dragging) drag(x + grip.x, y + grip.y);
	});
	tools.dropped.connect(endTouchDrag);
	tools.copyPressed.connect(() => {
		if (!copySelection()) return;
		tools.copied = true;
		placeTools();
	});
	tools.copyShown.connect(clearSelection);
	tools.wholePressed.connect(() => {
		if (!selected) return;
		const { start, end } = selected;
		selected = { start: { node: start.node, at: 0 }, end: { node: end.node, at: helperOf(end.node).edit.length } };
		paint();
	});
}

// ── Which text ─────────────────────────────────────────────────────────────

/** The element whose `select-text` or `select-all` applies to this one, or null. */
export function selectable(node) {
	let found;
	for (let at = node; at; at = at.parent) {
		if (at.name === 'button') return null;
		const own = at.layout?.select;
		if (found === undefined && own && own !== 'auto') found = own === 'none' ? null : at;
	}
	return found ?? null;
}

/** Every text that can be selected, in document order. */
function texts(maxAge = 0) {
	const now = Date.now();
	if (maxAge && now - known.time < maxAge) return known.list;
	const list = [];
	const visit = (node, on) => {
		if (node.type === 'element') {
			if (node.name === 'button' || node.item?.visible === false) return;
			const own = node.layout?.select;
			if (own && own !== 'auto') on = own !== 'none';
			if (on && node.name === 'text') list.push(node);
		}
		for (const child of node.children ?? []) visit(child, on);
	};
	if (root) visit(root, false);
	known = { time: now, list };
	return list;
}

/** The innermost element under a point. */
function nodeAt(x, y) {
	const visit = (node) => {
		const item = node.type === 'element' ? node.item : null;
		let inside = false;
		if (item) {
			if (!item.visible || typeof item.mapFromItem !== 'function') return null;
			const p = item.mapFromItem(stage, x, y);
			inside = p.x >= 0 && p.y >= 0 && p.x < item.width && p.y < item.height;
			if (!inside && (item.clip || node.scrollView)) return null;
		}
		const children = (node.children ?? []).filter((child) => child.type === 'element' && child.item);
		const height = (child) => (child.isPortal ? 1e9 : (child.item.z ?? 0));
		// The last one drawn is on top. A stable sort keeps their order otherwise.
		if (children.some((child) => height(child) !== 0)) children.sort((a, b) => height(a) - height(b));
		for (let i = children.length - 1; i >= 0; i--) {
			const hit = visit(children[i]);
			if (hit) return hit;
		}
		return inside && !node.isPortal ? node : null;
	};
	return root ? visit(root) : null;
}

// ── Where each letter is ───────────────────────────────────────────────────

function helperOf(node) {
	let helper = helpers.get(node);
	if (!helper) {
		const changed = () => refresh();
		helper = { edit: tools.newEdit(), marks: [], key: '', lines: [], changed };
		helpers.set(node, helper);
		for (const name of ['textChanged', 'widthChanged', 'contentSizeChanged']) node.item[name]?.connect(changed);
	}
	const { item } = node;
	const { edit } = helper;
	const key = [item.width, item.lineCount, item.contentWidth, item.contentHeight, item.text].join('|');
	if (key === helper.key) return helper;
	helper.key = key;
	helper.painted = '';
	edit.font = item.font;
	edit.textFormat = item.textFormat === 4 ? 1 : item.textFormat; // It has no StyledText, only RichText.
	edit.horizontalAlignment = item.effectiveHorizontalAlignment;
	edit.width = Math.max(1, item.width - item.leftPadding - item.rightPadding);
	edit.wrapMode = item.lineCount > 1 || item.truncated || item.textFormat === 1 ? item.wrapMode : 0;
	edit.text = item.text;
	helper.plain = edit.getText(0, edit.length);

	helper.lines = [];
	for (let y = 0; y < edit.contentHeight - 1; ) {
		const start = edit.positionAt(0, y + 1);
		const box = edit.positionToRectangle(start);
		const height = Math.max(1, box.height);
		helper.lines.push({ start, y: box.y, height });
		y = Math.max(y + 1, box.y + height);
	}
	if (helper.lines.length === 0) helper.lines.push({ start: 0, y: 0, height: 1 });
	return helper;
}

/** The lines as <text> draws them: how many show, their height, and the first one's top. */
function drawn(item, helper) {
	// In its full format a Text counts paragraphs, not lines.
	const count = item.textFormat === 1 ? helper.lines.length : Math.max(1, Math.min(helper.lines.length, item.lineCount));
	const pitch = item.lineHeightMode === 1 ? item.lineHeight : item.contentHeight / count;
	const spare = item.height - item.topPadding - item.bottomPadding - item.contentHeight;
	const align = { 128: 0.5, 64: 1 }[item.verticalAlignment] ?? 0; // AlignVCenter, AlignBottom
	return { count, pitch: pitch || 1, top: item.topPadding + Math.max(0, spare) * align };
}

function letterAt(node, x, y) {
	const { item } = node;
	const helper = helperOf(node);
	const { count, pitch, top } = drawn(item, helper);
	const p = item.mapFromItem(stage, x, y);
	// Half the extra line height sits above the letters, outside the first line.
	const half = Math.max(0, (pitch - item.contentHeight / count) / 2);
	const n = Math.floor((p.y - top + half) / pitch);
	if (n < 0 && p.y < 0) return { node, at: 0 };
	if (n >= count && p.y > item.height) return { node, at: helper.edit.length };
	const line = helper.lines[Math.max(0, Math.min(count - 1, n))];
	return { node, at: helper.edit.positionAt(p.x - item.leftPadding, line.y + line.height / 2) };
}

/** The nearest letter of any text that can be selected. */
function nearest(x, y) {
	let best = null;
	for (const node of texts(200)) {
		const { item } = node;
		const p = item.mapFromItem(stage, x, y);
		const dx = Math.max(0, -p.x, p.x - item.width);
		const dy = Math.max(0, -p.y, p.y - item.height);
		if (!best || dy < best.dy || (dy === best.dy && dx < best.dx)) best = { node, dx, dy };
	}
	return best && letterAt(best.node, x, y);
}

/** What a press or a drag picks at a letter: that spot, its word, its paragraph, or all. */
function pick(letter) {
	const { node, at } = letter;
	if (mode === 'letter') return { start: letter, end: letter };
	if (mode === 'all') {
		const area = selectable(node);
		const inside = texts(200).filter((other) => selectable(other) === area);
		const last = inside[inside.length - 1] ?? node;
		return { start: { node: inside[0] ?? node, at: 0 }, end: { node: last, at: helperOf(last).edit.length } };
	}
	const { edit } = helperOf(node);
	if (mode === 'word') {
		edit.cursorPosition = at;
		edit.selectWord();
		return { start: { node, at: edit.selectionStart }, end: { node, at: edit.selectionEnd } };
	}
	const text = edit.getText(0, edit.length);
	const end = text.indexOf('\n', at);
	return {
		start: { node, at: at === 0 ? 0 : text.lastIndexOf('\n', at - 1) + 1 },
		end: { node, at: end < 0 ? text.length : end }
	};
}

// ── Pressing and dragging ──────────────────────────────────────────────────

function press(x, y, shift) {
	const now = Date.now();
	const again =
		now - lastPress.time < tools.clickInterval && Math.abs(x - lastPress.x) < 5 && Math.abs(y - lastPress.y) < 5;
	lastPress = { time: now, x, y, count: again ? lastPress.count + 1 : 1 };
	known.time = 0;

	const area = selectable(nodeAt(x, y));
	if (!area) return clearSelection();
	const extend = shift && anchor;
	if (!extend) {
		clearSelection();
		mode = area.layout.select === 'all' ? 'all' : ['letter', 'word', 'paragraph'][(lastPress.count - 1) % 3];
	}
	const letter = nearest(x, y);
	if (!letter) return;
	if (!extend) anchor = pick(letter);
	dragging = true;
	pointer = { x, y };
	select(letter);
}

function drag(x, y) {
	if (x === pointer.x && y === pointer.y) return;
	pointer = { x, y };
	const letter = nearest(x, y);
	if (letter) select(letter);
	tools.scrolling = scrollStep() !== 0;
}

function select(letter) {
	const list = texts(200);
	const before = (a, b) => {
		const d = list.indexOf(a.node) - list.indexOf(b.node);
		return d < 0 || (d === 0 && a.at < b.at);
	};
	const focus = pick(letter);
	const next = {
		start: before(focus.start, anchor.start) ? focus.start : anchor.start,
		end: before(anchor.end, focus.end) ? focus.end : anchor.end
	};
	// The two handles never meet: there is always a letter between them.
	if (byTouch && next.start.node === next.end.node && next.start.at === next.end.at) return;
	selected = next;
	paint();
}

// ── Touch ──────────────────────────────────────────────────────────────────

function startHolding() {
	if (!finger || finger.moved) return;
	const { x, y } = finger;
	known.time = 0;
	const area = selectable(nodeAt(x, y));
	const letter = area && nearest(x, y);
	if (!letter) return;
	clearSelection();
	byTouch = true;
	mode = area.layout.select === 'all' ? 'all' : 'word';
	anchor = pick(letter);
	startTouchDrag(x, y);
	select(letter);
}

function grabHandle(start, x, y) {
	if (!selected) return;
	const fixed = start ? selected.end : selected.start;
	const box = boxAt(start);
	if (!box) return;
	mode = 'letter';
	anchor = { start: fixed, end: fixed };
	grip = { x: (start ? box.x : box.x + box.width) - x, y: box.y + box.height / 2 - y };
	known.time = 0;
	startTouchDrag(x + grip.x, y + grip.y);
	placeTools();
}

function startTouchDrag(x, y) {
	dragging = true;
	pointer = { x, y };
	holdViews(true);
}

function endTouchDrag() {
	dragging = false;
	tools.scrolling = false;
	holdViews(false);
	placeTools();
}

/** Keep the finger from scrolling what is around the text while it selects. */
function holdViews(on) {
	for (const view of on ? viewsAround(anchor.start.node) : views) view._sqHeld = on;
}

function viewsAround(node) {
	const found = [];
	for (let at = node; at; at = at.parent) if (at.scrollView) found.push(at.scrollView);
	return found;
}

/** The highlight at one end of the selection, or where it would be, in the stage. */
function boxAt(start) {
	const { node, at } = start ? selected.start : selected.end;
	const helper = helpers.get(node);
	if (!helper) return null;
	const box = helper.boxes?.[start ? 0 : helper.boxes.length - 1] ?? spotAt(node, helper, at);
	const { x, y } = node.item.mapToItem(stage, box.x, box.y);
	return { x, y, width: box.width, height: box.height };
}

/** Where a letter begins. A selection that starts after a text's last letter has no highlight there. */
function spotAt(node, helper, at) {
	// Avoid destructuring parameters: Qt 6.12.0 QV4 binds destructured 2nd/3rd params to undefined.
	const { edit, lines } = helper;
	const { count, pitch, top } = drawn(node.item, helper);
	let n = 0;
	while (n + 1 < count && lines[n + 1].start <= at) n++;
	return { x: node.item.leftPadding + edit.positionToRectangle(at).x, y: top + n * pitch, width: 0, height: pitch };
}

const MOVES = ['contentYChanged', 'contentXChanged', 'heightChanged', '_sqStretchYChanged'];

function followViews(next) {
	if (next.length === views.length && next.every((view, i) => view === views[i])) return;
	for (const view of views) for (const name of MOVES) view[name].disconnect(placeTools);
	for (const view of views) if (!next.includes(view)) view._sqHeld = false;
	views = next;
	for (const view of views) for (const name of MOVES) view[name].connect(placeTools);
}

/** Put the handles at the ends of the selection, and the menu near it. */
function placeTools() {
	if (!tools) return;
	const { startHandle, endHandle, menu } = tools;
	const first = byTouch && selected ? boxAt(true) : null;
	const last = first && boxAt(false);
	if (!last) {
		startHandle.visible = endHandle.visible = menu.visible = false;
		return;
	}
	// What can be seen of the text: the stage, less what each <scroll> cuts off.
	let top = 0;
	let bottom = stage.height;
	for (const view of views) {
		const y = view.mapToItem(stage, 0, 0).y;
		top = Math.max(top, y);
		bottom = Math.min(bottom, y + view.height);
	}
	const shown = (y) => y >= top - 1 && y <= bottom + 1;
	const end = last.y + last.height;
	// A hidden handle would let go of the finger, so while dragging one that is
	// out of sight is only transparent.
	const look = (seen) => ({ visible: seen || dragging, opacity: seen ? 1 : 0 });
	Object.assign(startHandle, { x: first.x, y: first.y, line: first.height, ...look(shown(first.y)) });
	Object.assign(endHandle, { x: last.x + last.width, y: end, line: last.height, ...look(shown(end)) });

	menu.visible = !dragging && end > top && first.y < bottom;
	if (!menu.visible) return;
	// Above the first line, or below the last, or else over the middle.
	let y = first.y - 24 - menu.height;
	if (y < top + 4) y = end + 24;
	if (y > bottom - menu.height - 4) y = (top + bottom - menu.height) / 2;
	const oneLine = Math.abs(first.y - last.y) < 1;
	const middle = oneLine ? (first.x + last.x + last.width) / 2 : (Math.min(first.x, last.x) + Math.max(first.x + first.width, last.x + last.width)) / 2;
	menu.x = Math.round(Math.max(8, Math.min(stage.width - menu.width - 8, middle - menu.width / 2)));
	menu.y = Math.round(y);
}

/** The <scroll> around the text where the drag began. */
function scroller() {
	let node = anchor?.start.node;
	while (node && !node.scrollView) node = node.parent;
	return node?.scrollView ?? null;
}

/** How far to scroll now, for a pointer above or below the <scroll>. */
function scrollStep() {
	const view = scroller();
	if (!view) return 0;
	const { y } = view.mapFromItem(stage, pointer.x, pointer.y);
	const past = y < 0 ? y : Math.max(0, y - view.height);
	const step = Math.sign(past) * Math.min(30, Math.max(1, Math.abs(past) / 4));
	const max = Math.max(0, view.contentHeight - view.height);
	return past === 0 ? 0 : Math.max(0, Math.min(max, view.contentY + step)) - view.contentY;
}

function scrollToPointer() {
	const step = dragging ? scrollStep() : 0;
	tools.scrolling = step !== 0;
	if (step === 0) return;
	scroller().contentY += step;
	const letter = nearest(pointer.x, pointer.y);
	if (letter) select(letter);
}

// ── Highlight and copy ─────────────────────────────────────────────────────

/** The selected part of each text, in document order. */
function parts(maxAge) {
	if (!selected) return [];
	const list = texts(maxAge);
	const first = list.indexOf(selected.start.node);
	const last = list.indexOf(selected.end.node);
	if (first < 0 || last < 0) return [];
	return list.slice(first, last + 1).map((node, i, all) => ({
		node,
		from: i === 0 ? selected.start.at : 0,
		to: i === all.length - 1 ? selected.end.at : helperOf(node).edit.length
	}));
}

/** The left and right edge of the letters `from` to `to`, all on one line. */
function extent(edit, from, to, wraps) {
	let left = Infinity;
	let right = -Infinity;
	for (let at = from; at <= to; at++) {
		const { x } = edit.positionToRectangle(at);
		left = Math.min(left, x);
		right = Math.max(right, x);
	}
	// A line broken without a space: the last letter ends where the line does.
	if (wraps && !/\s/.test(edit.getText(to, to + 1))) right = Math.max(right, edit.contentWidth);
	return [left, right];
}

function paint() {
	const now = new Map(parts(200).map((part) => [part.node, part]));
	for (const [node, helper] of helpers) {
		const part = now.get(node);
		if (part) helperOf(node);
		// Most texts of a long selection stay as they are while its end moves.
		const range = part ? `${part.from} ${part.to}` : 'none';
		if (range === helper.painted) continue;
		helper.painted = range;
		const boxes = part ? boxesOf(node, helper, part) : [];
		helper.boxes = boxes;
		while (helper.marks.length > boxes.length) helper.marks.pop().destroy();
		while (helper.marks.length < boxes.length) helper.marks.push(tools.newMark(node.item));
		boxes.forEach((box, i) => Object.assign(helper.marks[i], box));
	}
	if (byTouch && selected) {
		const ends = [...viewsAround(selected.start.node), ...viewsAround(selected.end.node)];
		followViews(ends.filter((view, i) => ends.indexOf(view) === i));
	}
	placeTools();
}

function boxesOf(node, helper, part) {
	// Avoid destructuring parameters: Qt 6.12.0 QV4 binds destructured 2nd/3rd params to undefined.
	const { edit, lines } = helper;
	const { from, to } = part;
	const { item } = node;
	const { count, pitch, top } = drawn(item, helper);
	const natural = lines[0].height;
	const half = item.lineHeightMode === 1 ? (pitch - natural) / 2 : 0;
	const boxes = [];
	for (let n = 0; n < count && lines[n].start <= to; n++) {
		const next = lines[n + 1]?.start ?? Infinity;
		if (next <= from || from === to) continue;
		const whole = to >= next;
		const [left, right] = extent(edit, Math.max(from, lines[n].start), whole ? next - 1 : to, whole);
		if (right === left && !whole) continue;
		boxes.push({
			x: item.leftPadding + left,
			y: top + n * pitch - half,
			// An empty line still shows that it is selected.
			width: Math.min(Math.max(4, right - left), Math.max(4, item.width - item.leftPadding - left)),
			height: pitch
		});
	}
	return boxes;
}

/** The selected text, with a line break between one <text> and the next. */
export function selectedText() {
	return parts()
		.map(({ node, from, to }) => helperOf(node).edit.getText(from, to))
		.join('\n');
}

/** Copy the selection. Returns whether there was one. */
export function copySelection() {
	const text = selectedText();
	if (!text) return false;
	tools.copy(text);
	return true;
}

export function clearSelection() {
	anchor = selected = null;
	dragging = false;
	byTouch = false;
	followViews([]);
	if (tools) {
		tools.scrolling = tools.copied = false;
		placeTools();
	}
	for (const node of [...helpers.keys()]) release(node);
}

function release(node) {
	const { edit, marks, changed } = helpers.get(node);
	helpers.delete(node);
	for (const name of ['textChanged', 'widthChanged', 'contentSizeChanged']) node.item?.[name]?.disconnect(changed);
	for (const mark of marks) mark.destroy();
	edit.destroy();
}

/** The renderer is about to destroy this element. */
export function dropFromSelection(node) {
	if (!helpers.has(node)) return;
	const ends = [anchor?.start, anchor?.end, selected?.start, selected?.end];
	if (ends.some((end) => end?.node === node)) clearSelection();
	else release(node);
}

// A selected text changed. More text at its end leaves the selection as it is.
function refresh() {
	if (refreshing || !selected) return;
	refreshing = true;
	queueMicrotask(() => {
		refreshing = false;
		if (!selected) return;
		const { start, end } = selected;
		for (const [node, helper] of helpers) {
			const used = Math.max(0, ...[start, end].filter((spot) => spot.node === node).map((spot) => spot.at));
			const before = helper.plain.slice(0, used);
			if (!helperOf(node).plain.startsWith(before)) return clearSelection();
		}
		paint();
	});
}
