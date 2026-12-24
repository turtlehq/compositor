import { mount, unmount } from 'svelte';
import renderer from './renderer.js';
import { setHolder, clearAllTimers } from './qt.js';
import { registerRoot, unregisterRoot } from './layout.js';
import { setOverlay, clearOverlay } from './overlay.js';
import App from '../examples/App.svelte';

let active = null;

// Called from QML: `stage` is where the app's items go, `parking` an invisible
// item for items that are not in the scene.
export function start(stage, parking) {
	stop();
	setHolder(parking);

	// Create a root-level overlay item for <portal> children (z: 10000).
	const overlayItem = Qt.createQmlObject(
		'import QtQuick\nItem { anchors.fill: parent; z: 10000 }',
		stage,
		'svelte-qml:overlay'
	);
	setOverlay(overlayItem);

	const root = renderer.createFragment();
	root.item = stage;
	const app = mount(App, { target: root, renderer });
	registerRoot(root);
	active = { app, root, stage, parking, overlayItem };
	return app;
}

export function stop() {
	if (!active) return;
	const { app, root, stage, parking, overlayItem } = active;
	active = null;
	clearOverlay();
	unregisterRoot(root);
	clearAllTimers();
	unmount(app);
	for (const container of [stage, parking]) {
		if (!container) continue;
		const children = [];
		for (let i = 0; i < container.children.length; i++) children.push(container.children[i]);
		for (const child of children) child.destroy();
	}
	if (overlayItem) overlayItem.destroy();
}
