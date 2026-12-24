import { mount, unmount } from 'svelte';
import renderer from './renderer.js';
import { setHolder, clearAllTimers } from './qt.js';
import { registerRoot, unregisterRoot } from './layout.js';
import Counter from './Counter.svelte';

let active = null;

// Called from QML: `stage` is where the app's items go, `parking` an invisible
// item for items that are not in the scene.
export function start(stage, parking) {
	stop();
	setHolder(parking);
	const root = renderer.createFragment();
	root.item = stage;
	const app = mount(Counter, { target: root, renderer });
	registerRoot(root);
	active = { app, root, stage, parking };
	return app;
}

export function stop() {
	if (!active) return;
	const { app, root, stage, parking } = active;
	active = null;
	unregisterRoot(root);
	clearAllTimers();
	unmount(app);
	for (const container of [stage, parking]) {
		if (!container) continue;
		const children = [];
		for (let i = 0; i < container.children.length; i++) children.push(container.children[i]);
		for (const child of children) child.destroy();
	}
}
