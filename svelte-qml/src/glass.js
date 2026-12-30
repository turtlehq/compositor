// The `glass` class: Apple's Liquid Glass on a Mac that has it (macOS 26 or later,
// with the plugin in native/glass). Anywhere else it is a plain panel.
// `--no-glass` skips the plugin, so a Mac window draws the same plain panel as
// Linux and as the browser with `?no-glass`.
//
// What is on the glass is in a Qt window of its own, as only that keeps it in step
// with the glass. So the items of one app can be in several windows. Qt maps
// positions between them by itself. The two things that don't work across windows
// are here: going up from an item to what is around it, and giving it the focus.
import { dispatchEvent, mapPointToStage } from './events.js';
import { onLayoutFlush } from './layout.js';
import { noGlassOnQml } from './no-glass.js';

let host = null; // GlassHost in the page
let leaveHover = null;
const panels = new Map(); // the name of a panel's content item -> its GlassPanel

/** Look for the plugin. Returns a function that lets go of it. */
export function watchGlass(stage, onLeave) {
	if (noGlassOnQml()) return () => {};
	try {
		const found = Qt.createQmlObject('import SvelteQml.Glass\nGlassHost {}', stage, 'svelte-qml:glass-host');
		if (found.available) host = found;
		else found.destroy();
	} catch {
		// Not built, or another system.
	}
	if (!host) return () => {};
	leaveHover = onLeave;
	// Before anything measures where it is, as a panel may have moved with the page.
	const stop = onLayoutFlush(() => {
		if (panels.size > 0) host.sync();
	});
	return () => {
		stop();
		panels.clear();
		host.destroy();
		host = leaveHover = null;
	};
}

export function hasGlass() {
	return host !== null;
}

/** The GlassHost, whose `focusedItem` is in the page or on any panel. */
export function glassHost() {
	return host;
}

/** The item that what is inside an element belongs in: on its glass, if it has any. */
export function bodyOf(element) {
	return element.glass ? element.glass.content : element.item;
}

/** What is around an item. The content of a panel is in the panel, though Qt sees a separate window. */
export function parentOf(item) {
	return item.parent ?? panels.get(item.objectName) ?? null;
}

/** Give an item the focus, and the window it is in the keys. */
export function giveFocus(item, ...reason) {
	item.forceActiveFocus(...reason);
	if (!host) return;
	let top = item;
	while (top.parent) top = top.parent;
	(panels.get(top.objectName) ?? host).takeKeys();
}

/**
 * Put an element on glass (`glass`), only above other glass (`above`), or back in
 * the page (null). `look` is what to draw there: { tint } or { color, radius, borderColor, borderWidth }.
 */
export function setGlass(element, kind, look = {}, mouse = true) {
	if ((element.glass ? element.glassKind : null) !== kind) {
		if (element.glass) setPlace(element, null);
		if (kind) setPlace(element, kind);
	}
	const panel = element.glass;
	if (!panel) return;
	panel.mouse = mouse;
	if (kind === 'glass') panel.tint = look.tint;
	else Object.assign(element.glassBack, look);
}

function setPlace(element, kind) {
	const on = kind !== null;
	const from = bodyOf(element);
	const inside = [...from.children];
	if (on) {
		const panel = Qt.createQmlObject(
			`import SvelteQml.Glass\nGlassPanel { anchors.fill: parent; radius: parent.radius; glass: ${kind === 'glass'} }`,
			element.item,
			'svelte-qml:glass'
		);
		element.glassKind = kind;
		element.glass = panel;
		panels.set(panel.content.objectName, panel);
		// What the stage has for the page: a press on nothing in particular, and the
		// pointer leaving.
		const catcher = Qt.createQmlObject(
			`import QtQuick
			Item {
				id: catcher
				objectName: "glass-events"
				anchors.fill: parent
				z: -1000
				signal pressed(real x, real y)
				signal exited()
				HoverHandler { onHoveredChanged: if (!hovered) catcher.exited() }
				TapHandler {
					gesturePolicy: TapHandler.ReleaseWithinBounds
					onPressedChanged: if (pressed) catcher.pressed(point.position.x, point.position.y)
				}
			}`,
			panel.content,
			'svelte-qml:glass-events'
		);
		catcher.pressed.connect((x, y) => {
			leaveHover?.();
			dispatchEvent(element, 'pointerdown', { ...mapPointToStage(element.item, x, y), x, y, button: 0 });
		});
		catcher.exited.connect(() => leaveHover?.());
		// The element's own background would be in the page, below the glass.
		if (kind === 'above') {
			element.glassBack = Qt.createQmlObject(
				`import QtQuick
				Rectangle {
					property alias borderColor: back.border.color
					property alias borderWidth: back.border.width
					id: back
					objectName: "glass-back"
					anchors.fill: parent
					z: -1001
				}`,
				panel.content,
				'svelte-qml:glass-back'
			);
		}
	}
	const panel = element.glass;
	const to = on ? panel.content : element.item;
	for (const item of inside) if (!/^glass-/.test(item.objectName)) item.parent = to;
	for (const handler of [element.evHover, element.twHover, element.twTap]) {
		if (handler?.parent) handler.parent = to;
	}
	if (!on) releaseGlass(element);
}

/** The element is going, or no longer on glass. */
export function releaseGlass(element) {
	const panel = element.glass;
	if (!panel) return;
	element.glass = element.glassBack = null;
	panels.delete(panel.content.objectName);
	panel.destroy();
}
