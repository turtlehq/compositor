import { mount, unmount } from 'svelte';
import renderer from './renderer.js';
import { setHolder, clearAllTimers } from './qt.js';
import { registerRoot, unregisterRoot } from './layout.js';
import { setOverlay, clearOverlay } from './overlay.js';
import { clearEventState, dispatchEvent, normalizeQtKey, setEventStage } from './events.js';
import { resetA11yBridge } from './a11y.js';
import App from '../examples/App.svelte';

let active = null;

// Called from QML: `stage` is where the app's items go, `parking` an invisible
// item for items that are not in the scene.
export function start(stage, parking) {
	stop();
	setHolder(parking);
	setEventStage(stage);

	// Create a root-level overlay item for <portal> children (z: 10000).
	const overlayItem = Qt.createQmlObject(
		'import QtQuick\nItem { anchors.fill: parent; z: 10000 }',
		stage,
		'svelte-qml:overlay'
	);
	setOverlay(overlayItem);

	const root = renderer.createFragment();
	root.item = stage;

	// Passive stage pointer & key fallback so window-level listeners
	// (DismissableLayer outside-click + Escape) fire even on bare stage.
	const stageCatcher = Qt.createQmlObject(
		`import QtQuick
		Item {
			anchors.fill: parent
			z: -1000
			focus: true
			TapHandler {
				gesturePolicy: TapHandler.ReleaseWithinBounds
				onPressedChanged: if (pressed) stagePointerDown(point.position.x, point.position.y)
			}
			signal stagePointerDown(real px, real py)
			signal stageKeyDown(int key, string text, int modifiers)
			Keys.onPressed: (ev) => { stageKeyDown(ev.key, ev.text, ev.modifiers) }
		}`,
		stage,
		'svelte-qml:stage-events'
	);
	stageCatcher.stagePointerDown.connect((px, py) => {
		dispatchEvent(root, 'pointerdown', { clientX: px, clientY: py, x: px, y: py, button: 0 });
	});
	stageCatcher.stageKeyDown.connect((code, text, mods) => {
		const key = normalizeQtKey(code, text);
		dispatchEvent(root, 'keydown', {
			key,
			code: key,
			shiftKey: Boolean(mods & 0x02000000) || code === 16777218,
			ctrlKey: Boolean(mods & 0x04000000),
			altKey: Boolean(mods & 0x08000000),
			metaKey: Boolean(mods & 0x10000000)
		});
	});

	const app = mount(App, { target: root, renderer });
	registerRoot(root);
	active = { app, root, stage, parking, overlayItem, stageCatcher };
	return app;
}

export function stop() {
	if (!active) return;
	const { app, root, stage, parking, overlayItem, stageCatcher } = active;
	active = null;
	clearOverlay();
	clearEventState();
	resetA11yBridge();
	unregisterRoot(root);
	clearAllTimers();
	unmount(app);
	if (stageCatcher) stageCatcher.destroy();
	for (const container of [stage, parking]) {
		if (!container) continue;
		const children = [];
		for (let i = 0; i < container.children.length; i++) children.push(container.children[i]);
		for (const child of children) child.destroy();
	}
	if (overlayItem) overlayItem.destroy();
}
