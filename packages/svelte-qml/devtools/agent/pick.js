// Element picker overlay: hover outline, click select, card, keys. Sits on pickOverlay, not stage.
import {
	boxOf,
	clearHighlight,
	elementAt,
	getStage,
	onPickEnd,
	registerCommand,
	selectionJson,
	sourceLoc
} from './commands.js';

/* global DEVTOOLS_URL */

let shell = null;
let overlay = null;
let picking = false;
let selected = null;
let hoverFrame = null;
let selectFrame = null;
let ui = null;
let shortcut = null;
let onSelectionChange = () => {};

const round = (n) => Math.round(n * 100) / 100;

function notifyHub(payload) {
	if (typeof DEVTOOLS_URL !== 'string') return;
	const request = new XMLHttpRequest();
	request.open('POST', `${DEVTOOLS_URL}/selection`);
	request.setRequestHeader('Content-Type', 'application/json');
	request.send(JSON.stringify({ selection: payload }));
}

function hubOpen(which, index = 0) {
	if (typeof DEVTOOLS_URL !== 'string') return;
	const request = new XMLHttpRequest();
	request.open('POST', `${DEVTOOLS_URL}/open`);
	request.setRequestHeader('Content-Type', 'application/json');
	request.send(JSON.stringify({ which, index }));
}

function setWindowTitle() {
	if (!shell?.title) return;
	if (picking) {
		shell.title = 'Pick element (Cmd+Shift+C) — svelte-qml devtools';
		return;
	}
	shell.title = selected ? `Selected <${selected.tag}> — svelte-qml devtools` : 'svelte-qml devtools';
}

function destroyFrame(frame) {
	if (!frame) return;
	frame.destroy();
}

function makeFrame(target, label, { color = '#3b82f6', fill = '#333b82f6' } = {}) {
	const parent = overlay ?? getStage();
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
				visible = width > 0 && height > 0
			}
			z: 2000000
			color: "${fill}"
			border.color: "${color}"
			border.width: 2
			Timer { interval: 33; repeat: true; running: true; onTriggered: frame.follow() }
			Rectangle {
				y: frame.y >= parent.height - height ? 0 : (frame.y >= height ? -height : 0)
				width: Math.min(parent.width - 8, caption.implicitWidth + 10)
				height: caption.implicitHeight + 4
				color: "${color}"
				Text { id: caption; anchors.centerIn: parent; color: "white"; font.pixelSize: 11; elide: Text.ElideRight }
			}
		}`,
		parent,
		'svelte-qml:pick-frame'
	);
	frame.target = target;
	frame.label = label;
	frame.follow();
	return frame;
}

function labelFor(node) {
	const box = boxOf(node);
	const loc = sourceLoc(node);
	const where = loc ? `  ${loc.file.split('/').pop()}:${loc.line}` : '';
	return `<${node.name}> ${box ? `${Math.round(box.width)}x${Math.round(box.height)}` : ''}${where}`;
}

function cornerFor(box) {
	const stage = getStage();
	const corners = [
		{ name: 'tl', x: 8, y: 8 },
		{ name: 'tr', x: stage.width - 8, y: 8 },
		{ name: 'bl', x: 8, y: stage.height - 8 },
		{ name: 'br', x: stage.width - 8, y: stage.height - 8 }
	];
	const cx = box.x + box.width / 2;
	const cy = box.y + box.height / 2;
	let best = corners[0];
	let bestD = -Infinity;
	for (const c of corners) {
		const d = (c.x - cx) ** 2 + (c.y - cy) ** 2;
		if (d > bestD) {
			bestD = d;
			best = c;
		}
	}
	return best;
}

function refreshCard() {
	if (!ui) return;
	if (!selected) {
		ui.visible = false;
		return;
	}
	const box = selected.box ?? boxOf(selected.node);
	if (box) {
		const corner = cornerFor(box);
		ui.x = corner.name.endsWith('r') ? corner.x - ui.width : corner.x;
		ui.y = corner.name.startsWith('b') ? corner.y - ui.height : corner.y;
	}
	const written = selected.source ? `${selected.source.file.split('/').pop()}:${selected.source.line}` : '(unknown)';
	const used = selected.usedAt?.[0];
	const usedLine = used ? `${used.component} @ ${used.file.split('/').pop()}:${used.line}` : '(none)';
	ui.writtenText = written;
	ui.usedText = usedLine;
	ui.tagLine = `<${selected.tag}>  ${box ? `${round(box.width)}×${round(box.height)}` : ''}`;
	ui.classLine = selected.class ? String(selected.class) : '';
	ui.visible = true;
}

function applySelection(node, { reason } = {}) {
	destroyFrame(selectFrame);
	selectFrame = null;
	if (!node) {
		selected = null;
		notifyHub(null);
		onSelectionChange(null);
		setWindowTitle();
		refreshCard();
		return;
	}
	const payload = selectionJson(node);
	if (reason) payload.clearReason = reason;
	selected = { ...payload, node };
	selectFrame = makeFrame(node.item, labelFor(node), { color: '#22c55e', fill: '#3322c55e' });
	notifyHub(payload);
	onSelectionChange(payload);
	setWindowTitle();
	refreshCard();
}

export function getPickMode() {
	return picking;
}

export function getSelection() {
	return selected ? { ...selected, node: undefined } : null;
}

export function setPickMode(on) {
	const next = Boolean(on);
	if (picking === next) return { picking };
	picking = next;
	if (overlay?.enabled != null) {
		overlay.enabled = picking || Boolean(selected);
		overlay.visible = picking || Boolean(selected);
	}
	if (!picking) {
		destroyFrame(hoverFrame);
		hoverFrame = null;
	}
	if (picking) clearHighlight();
	setWindowTitle();
	return { picking };
}

export function togglePickMode() {
	return setPickMode(!picking);
}

export function clearSelection() {
	applySelection(null);
	if (!picking) setPickMode(false);
}

function parentElement(node) {
	let parent = node.parent;
	while (parent && parent.type !== 'element') parent = parent.parent;
	return parent?.type === 'element' ? parent : null;
}

function onHover(px, py) {
	if (!picking) return;
	const node = elementAt(px, py);
	destroyFrame(hoverFrame);
	hoverFrame = null;
	if (!node) return;
	hoverFrame = makeFrame(node.item, labelFor(node));
}

function onPickClick(px, py) {
	if (!picking) return;
	const node = elementAt(px, py);
	setPickMode(false);
	if (node) applySelection(node);
}

function onOverlayKey(key, modifiers) {
	const ESC = 16777216;
	const UP = 16777235;
	if (key === ESC) {
		if (picking) setPickMode(false);
		else clearSelection();
		return true;
	}
	if (key === UP && modifiers === 0 && selected?.node) {
		const parent = parentElement(selected.node);
		if (parent) applySelection(parent);
		return true;
	}
	return false;
}

function hideOverlay() {
	if (!overlay) return;
	overlay.enabled = false;
	overlay.visible = false;
}

function destroyOverlayChildren() {
	if (!overlay?.children) return;
	const children = [];
	for (let i = 0; i < overlay.children.length; i++) children.push(overlay.children[i]);
	for (const child of children) child.destroy();
}

function buildOverlay() {
	if (!overlay) return;
	// The overlay sits above the app. Leave it off until picking starts, even if
	// a later createQmlObject throws.
	hideOverlay();
	ui = Qt.createQmlObject(
		`import QtQuick
		Rectangle {
			id: card
			property string tagLine: ""
			property string classLine: ""
			property string writtenText: ""
			property string usedText: ""
			property var bridge
			width: Math.min(parent.width - 16, Math.max(tagText.implicitWidth, writtenHit.implicitWidth, usedHit.implicitWidth) + 20)
			height: tagText.height + classText.height + writtenHit.height + usedHit.height + 20
			z: 2000002
			radius: 6
			color: "#27272a"
			border.color: "#3f3f46"
			Column {
				anchors.fill: parent
				anchors.margins: 10
				spacing: 4
				Text { id: tagText; text: card.tagLine; color: "#fafafa"; font.pixelSize: 12; font.bold: true }
				Text { id: classText; text: card.classLine; color: "#a1a1aa"; font.pixelSize: 11; visible: text !== "" }
				Item {
					id: writtenHit
					implicitWidth: writtenRow.implicitWidth
					implicitHeight: writtenRow.implicitHeight
					Row {
						id: writtenRow
						spacing: 6
						Text { text: "Written at:"; color: "#71717a"; font.pixelSize: 11 }
						Text { id: writtenBtn; text: card.writtenText; color: "#60a5fa"; font.pixelSize: 11 }
					}
					MouseArea { anchors.fill: parent; onClicked: card.bridge && card.bridge.openWritten() }
				}
				Item {
					id: usedHit
					implicitWidth: usedRow.implicitWidth
					implicitHeight: usedRow.implicitHeight
					Row {
						id: usedRow
						spacing: 6
						Text { text: "Used at:"; color: "#71717a"; font.pixelSize: 11 }
						Text { id: usedBtn; text: card.usedText; color: "#60a5fa"; font.pixelSize: 11 }
					}
					MouseArea { anchors.fill: parent; onClicked: card.bridge && card.bridge.openUsed() }
				}
			}
		}`,
		overlay,
		'svelte-qml:pick-card'
	);
	ui.visible = false;

	const bridge = Qt.createQmlObject(
		`import QtQuick
		QtObject {
			id: bridge
			property var hub
			function openWritten() { hub.hubOpen("source") }
			function openUsed() { hub.hubOpen("usedAt") }
		}`,
		overlay,
		'svelte-qml:pick-bridge'
	);
	bridge.hub = { hubOpen };
	ui.bridge = bridge;

	const input = Qt.createQmlObject(
		`import QtQuick
		Item {
			id: input
			anchors.fill: parent
			property var pick
			Keys.enabled: parent.enabled
			focus: parent.enabled
			MouseArea {
				anchors.fill: parent
				hoverEnabled: true
				acceptedButtons: Qt.LeftButton
				onPositionChanged: (mouse) => input.pick && input.pick.onHover(mouse.x, mouse.y)
				onClicked: (mouse) => input.pick && input.pick.onPickClick(mouse.x, mouse.y)
			}
			Keys.onPressed: (event) => {
				if (input.pick && input.pick.onOverlayKey(event.key, event.modifiers)) event.accepted = true
			}
		}`,
		overlay,
		'svelte-qml:pick-input'
	);
	input.pick = { onHover, onPickClick, onOverlayKey };

	if (shell) {
		shortcut = Qt.createQmlObject(
			`import QtQuick
			Shortcut {
				id: shortcut
				property var pick
				sequences: ["Ctrl+Shift+C", "Meta+Shift+C"]
				onActivated: if (shortcut.pick) shortcut.pick.toggle()
			}`,
			shell,
			'svelte-qml:pick-shortcut'
		);
		shortcut.pick = { toggle: togglePickMode };
	}
	hideOverlay();
}

export function initPick(pickOverlay, devtoolsWindow, onChange) {
	teardownPick();
	shell = devtoolsWindow ?? null;
	overlay = pickOverlay ?? null;
	if (onChange) onSelectionChange = onChange;
	try {
		if (overlay) buildOverlay();
	} catch (error) {
		hideOverlay();
		throw error;
	}
	setWindowTitle();
}

export function teardownPick() {
	picking = false;
	destroyFrame(hoverFrame);
	destroyFrame(selectFrame);
	selected = null;
	hoverFrame = null;
	selectFrame = null;
	if (shortcut) shortcut.destroy();
	destroyOverlayChildren();
	hideOverlay();
	ui = null;
	shortcut = null;
	overlay = null;
	shell = null;
	onSelectionChange = () => {};
}

export function onSessionBegan() {
	if (!selected) return;
	applySelection(null, { reason: 'The app reloaded; re-pick the element or call tree and inspect by id.' });
}

export function pickModeCommand(params = {}) {
	if (params.toggle) return togglePickMode();
	if (params.enabled === true) return setPickMode(true);
	if (params.enabled === false) return setPickMode(false);
	if (params.clear) {
		clearSelection();
		return { picking: getPickMode(), selection: getSelection() };
	}
	return { picking: getPickMode(), selection: getSelection() };
}

registerCommand('pickMode', pickModeCommand);
onPickEnd(teardownPick);