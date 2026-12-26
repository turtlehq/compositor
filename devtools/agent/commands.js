// What the devtools can ask of the running app. Results are plain JSON.
import { contains, scrollIntoView } from '../../src/platform.js';
import { getRoot, readItem, takeClicked } from './track.js';

let stage = null;
let session = 0;
let nextId = 1;
let highlighted = null;
const testers = {};

/** Ids are `<session>.<number>`, so one from before a reload can't match a new element. */
export function begin(stageItem, sessionNumber) {
	stage = stageItem;
	session = sessionNumber;
	nextId = 1;
}

export function end() {
	clearHighlight();
	for (const type of Object.keys(testers)) {
		testers[type].destroy();
		delete testers[type];
	}
	stage = null;
}

function idOf(node) {
	const record = (node.devtools ??= { updates: {}, events: {}, stale: {} });
	if (record.session !== session) {
		record.session = session;
		record.id = `${session}.${nextId++}`;
	}
	return record.id;
}

function mountedRoot() {
	const root = getRoot();
	if (!root) throw new Error('Nothing is mounted yet.');
	return root;
}

function resolve(id) {
	const find = (node) => {
		if (node.type === 'element' && node.devtools?.session === session && node.devtools.id === id) return node;
		for (const child of node.children ?? []) {
			const hit = find(child);
			if (hit) return hit;
		}
		return null;
	};
	const node = find(mountedRoot());
	if (node) return node;
	const old = String(id).split('.')[0] !== String(session);
	throw new Error(`No element ${id}. ${old ? 'The app has reloaded since' : 'It may have been removed'}; call tree again.`);
}

const round = (n) => Math.round(n * 100) / 100;

/** Where the element is in the window, or null for a <path>, which has no box. */
function boxOf(node) {
	const item = node.item;
	if (typeof item?.mapToItem !== 'function') return null;
	const p = item.mapToItem(stage, 0, 0);
	return { x: round(p.x), y: round(p.y), width: round(item.width), height: round(item.height) };
}

function textOf(node) {
	if (node.textInput) return node.textInput.echoMode ? '(hidden)' : node.textInput.text;
	return (node.children ?? []).map((c) => (c.type === 'text' ? c.data : '')).join('').trim();
}

const baseName = (file) => String(file).split('/').pop();
const place = (at) => `${at.file}:${at.line}${at.column == null ? '' : `:${at.column + 1}`}`;

function sourceOf(node) {
	const loc = node.__svelte_meta?.loc;
	return loc ? place(loc) : null;
}

/** The components and blocks the element was created in, innermost first. */
function createdIn(node) {
	const out = [];
	for (let at = node.__svelte_meta?.parent; at; at = at.parent) {
		out.push(`${at.type === 'component' ? `<${at.componentTag}>` : `{#${at.type}}`} at ${place(at)}`);
	}
	return out;
}

const totalUpdates = (node) => Object.values(node.devtools?.updates ?? {}).reduce((a, b) => a + b, 0);

const isShown = (node) => node.item?.visible !== false;

function line(node, depth) {
	const parts = [`${'  '.repeat(depth)}${idOf(node)} <${node.name}>`];
	const text = textOf(node).replace(/\s+/g, ' ');
	if (text) parts.push(JSON.stringify(text.length > 60 ? `${text.slice(0, 57)}...` : text));
	const box = boxOf(node);
	if (box) parts.push(`${Math.round(box.width)}x${Math.round(box.height)} at ${Math.round(box.x)},${Math.round(box.y)}`);
	const loc = node.__svelte_meta?.loc;
	if (loc) parts.push(`${baseName(loc.file)}:${loc.line}`);
	const events = Object.keys(node.devtools.events);
	if (events.length) parts.push(`on:${events.join(',')}`);
	const updates = totalUpdates(node);
	if (updates) parts.push(`updates:${updates}`);
	if (!isShown(node)) parts.push('hidden');
	return parts.join('  ');
}

function tree({ id, depth = Infinity, match, limit = 300 } = {}) {
	const lines = [];
	let left = 0;
	const wanted = match?.toLowerCase();
	const visit = (node, level) => {
		if (node.type === 'element') {
			const text = line(node, wanted ? 0 : level);
			if (!wanted || `${text} ${node.attributes.class ?? ''}`.toLowerCase().includes(wanted)) {
				if (lines.length < limit) lines.push(text);
				else left++;
			}
		}
		const next = node.type === 'element' ? level + 1 : level;
		if (next > depth) return;
		for (const child of node.children ?? []) visit(child, next);
	};
	visit(id ? resolve(id) : mountedRoot(), 0);
	if (left) lines.push(`... ${left} more. Pass id, depth or match to narrow it down.`);
	return lines.join('\n') || (match ? `Nothing matches "${match}".` : 'The app has no elements.');
}

function plain(value) {
	if (value == null || typeof value === 'number' || typeof value === 'boolean') return value;
	if (typeof value === 'function') return '(function)';
	const text = String(value);
	return text.length > 500 ? `${text.slice(0, 500)}...` : text;
}

function plainEntries(object) {
	const out = {};
	for (const [key, value] of Object.entries(object ?? {})) out[key] = plain(value);
	return out;
}

const ITEM_PROPERTIES = [
	'visible', 'enabled', 'opacity', 'z', 'clip', 'scale', 'rotation', 'activeFocus',
	'implicitWidth', 'implicitHeight', 'color', 'radius', 'source', 'status', 'wrapMode'
];

function itemState({ item, textInput }) {
	const out = { type: String(item).replace(/_QML.*|\(.*/, '') };
	for (const key of ITEM_PROPERTIES) if (key in item) out[key] = plain(item[key]);
	// An <input> is a frame with the real text field inside it.
	if (textInput) out.activeFocus = textInput.activeFocus;
	return out;
}

function warningsFor(node) {
	const out = [];
	if (node.attributes.style != null) out.push('style is ignored on QML; use classes.');
	for (const [name, value] of Object.entries(node.devtools.stale)) {
		// Layout may have set it since.
		if (readItem(node.item, name) === value) out.push(`${name} was removed, but its item still has it (${plain(value)}).`);
	}
	const box = boxOf(node);
	if (box && isShown(node) && (box.width === 0 || box.height === 0)) out.push('It is shown but has no size.');
	return out;
}

function elementAbove(node) {
	let parent = node.parent;
	while (parent && parent.type !== 'element') parent = parent.parent;
	return parent;
}

function inspect({ id }) {
	const node = resolve(id);
	const { class: classes, ...attributes } = node.attributes;
	if (node.textInput?.echoMode && 'value' in attributes) attributes.value = '(hidden)';
	const above = elementAbove(node);
	const scroll = node.scrollView;
	return {
		id,
		tag: node.name,
		text: textOf(node) || undefined,
		source: sourceOf(node),
		createdIn: createdIn(node),
		class: classes == null ? undefined : plain(classes),
		attributes: plainEntries(attributes),
		listeners: node.devtools.events,
		box: boxOf(node),
		layout: {
			asked: plainEntries(node.layout),
			// What the layout engine tried: the room offered, and the size that came out.
			measured: (node.kept ?? []).map((k) => ({
				offered: [k.availW ?? null, k.availH ?? null],
				size: [round(k.width), round(k.height)],
				mode: k.mode ?? undefined
			})),
			parent: above && { id: idOf(above), tag: above.name, box: boxOf(above), asked: plainEntries(above.layout) }
		},
		scroll: scroll
			? { x: scroll.contentX, y: scroll.contentY, contentWidth: scroll.contentWidth, contentHeight: scroll.contentHeight }
			: undefined,
		item: itemState(node),
		updates: node.devtools.updates,
		children: node.children.filter((c) => c.type === 'element').map((c) => `${idOf(c)} <${c.name}>`),
		warnings: warningsFor(node)
	};
}

function clearHighlight() {
	if (!highlighted) return;
	clearTimeout(highlighted.timer);
	highlighted.frame.destroy();
	highlighted = null;
}

function highlight({ id, seconds = 3 }) {
	const node = resolve(id);
	const box = boxOf(node);
	if (!box) throw new Error(`<${node.name}> has no box of its own; highlight its parent.`);
	clearHighlight();
	const frame = Qt.createQmlObject(
		`import QtQuick
		Rectangle {
			id: frame
			property Item target
			property alias label: caption.text
			function follow() {
				if (!target) { visible = false; return }
				const p = target.mapToItem(parent, 0, 0)
				x = p.x; y = p.y; width = target.width; height = target.height
			}
			z: 2000000
			color: "#333b82f6"
			border.color: "#3b82f6"
			border.width: 2
			Timer { interval: 33; repeat: true; running: true; onTriggered: frame.follow() }
			Rectangle {
				y: frame.y >= height ? -height : 0
				width: caption.implicitWidth + 10
				height: caption.implicitHeight + 4
				color: "#3b82f6"
				Text { id: caption; anchors.centerIn: parent; color: "white"; font.pixelSize: 11 }
			}
		}`,
		stage,
		'svelte-qml:devtools-highlight'
	);
	frame.target = node.item;
	const loc = node.__svelte_meta?.loc;
	frame.label = `<${node.name}> ${Math.round(box.width)}x${Math.round(box.height)}${loc ? `  ${baseName(loc.file)}:${loc.line}` : ''}`;
	frame.follow();
	highlighted = { frame, timer: setTimeout(clearHighlight, seconds * 1000) };

	const outside = box.x >= stage.width || box.y >= stage.height || box.x + box.width <= 0 || box.y + box.height <= 0;
	const note = !isShown(node)
		? 'The element is hidden; the frame marks where it would be.'
		: outside ? 'The element is outside the window, so the frame is too.' : undefined;
	return { id, box, seconds, note };
}

// QtTest sends events and takes pictures the way Qt's own test runner does.
function tester(type) {
	if (!testers[type]) {
		try {
			testers[type] = Qt.createQmlObject(`import QtTest\n${type} {}`, stage, 'svelte-qml:devtools-test');
		} catch {
			throw new Error('This needs the QtTest module, which this Qt does not have.');
		}
	}
	return testers[type];
}

function overlap(a, b) {
	const x = Math.max(a.x, b.x);
	const y = Math.max(a.y, b.y);
	return {
		x,
		y,
		width: Math.min(a.x + a.width, b.x + b.width) - x,
		height: Math.min(a.y + a.height, b.y + b.height) - y
	};
}

/** Scroll the element into view and return the part of it that can be seen. */
function reveal(node) {
	if (!boxOf(node)) throw new Error(`<${node.name}> has no box of its own; use its parent.`);
	if (!isShown(node)) throw new Error('The element is hidden.');
	scrollIntoView(node);
	let seen = overlap(boxOf(node), { x: 0, y: 0, width: stage.width, height: stage.height });
	for (let above = node.parent; above; above = above.parent) {
		if (above.scrollView) seen = overlap(seen, boxOf(above));
	}
	if (seen.width <= 0 || seen.height <= 0) throw new Error('The element has no size, or is outside the window and cannot be scrolled into view.');
	return seen;
}

function click({ id }) {
	const node = resolve(id);
	const seen = reveal(node);
	const at = { x: round(seen.x + seen.width / 2), y: round(seen.y + seen.height / 2) };
	takeClicked();
	// A real mouse event: whatever is on top at that point gets it.
	// The move first takes hover off wherever the last click left it.
	const mouse = tester('TestEvent');
	mouse.mouseMove(stage, at.x, at.y, -1, 0, 0);
	mouse.mouseClick(stage, at.x, at.y, 1, 0, -1);
	const got = takeClicked();

	let note;
	if (node.disabled) note = 'The element is disabled.';
	else if (!got && !node.textInput) note = 'No element with a click listener was there.';
	// Clicking a button's label is clicking the button, but a button that
	// leaves its click to something around it is covered or not enabled.
	else if (got && !contains(node, got) && (node.mouseArea || !contains(got, node))) note = 'Another element got the click.';
	return { id, at, receivedBy: got ? `${idOf(got)} <${got.name}>` : null, note };
}

function screenshot({ id, path }) {
	let page = stage;
	while (page.parent) page = page.parent;
	const node = id ? resolve(id) : null;
	const area = node ? reveal(node) : null;
	const camera = tester('TestResult');
	let image = camera.grabImage(page);
	if (node) {
		// It crops by the item's own x and y, not where the item is in the window,
		// so hand it an item whose x and y are that. It allows for the pixel ratio.
		const origin = stage.mapToItem(page, 0, 0);
		const frame = Qt.createQmlObject('import QtQuick\nItem {}', page, 'svelte-qml:devtools-crop');
		frame.x = origin.x + area.x;
		frame.y = origin.y + area.y;
		frame.width = area.width;
		frame.height = area.height;
		image = camera.grabImage(frame);
		frame.destroy();
	}
	image.save(path);
	const note = Qt.platform.pluginName === 'offscreen'
		? 'Taken offscreen, where elements with shader effects (shadow-*, blur-*) are not painted at all. Use a real window to judge those.'
		: undefined;
	return { id, width: image.width, height: image.height, note };
}

const commands = { tree, inspect, highlight, click, screenshot };

export function run(method, params) {
	if (!Object.prototype.hasOwnProperty.call(commands, method)) throw new Error(`Unknown command ${method}.`);
	return commands[method](params ?? {});
}
