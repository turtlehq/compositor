import { mount } from 'svelte';
import renderer from './renderer.js';
import { setHolder } from './qt.js';
import { registerRoot } from './layout.js';
import Counter from './Counter.svelte';

// Called from QML: `stage` is where the app's items go, `parking` an invisible
// item for items that are not in the scene.
export function start(stage, parking) {
	setHolder(parking);
	const root = renderer.createFragment();
	root.item = stage;
	const app = mount(Counter, { target: root, renderer });
	registerRoot(root);
	return app;
}
