import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

// Moving a node (insert) must keep what its class started; destroying it
// (remove) must stop it for the whole subtree.

function makeItem(parent) {
	const signal = { connect() {}, disconnect() {} };
	return {
		parent, x: 0, y: 0, width: 0, height: 0, implicitWidth: 0, implicitHeight: 0,
		opacity: 1, scale: 1, rotation: 0, visible: true, enabled: true, clip: false,
		color: 'transparent', radius: 0, border: { width: 0, color: '#000000' },
		transform: [], anchors: {}, layer: { enabled: false, effect: null },
		widthChanged: signal, heightChanged: signal, destroy() {}
	};
}

globalThis.Qt = {
	matrix4x4: (...v) => v,
	createComponent: () => ({ status: 1, createObject: (parent) => makeItem(parent) }),
	createQmlObject: (qml) => ({
		qml, running: false, destroyed: false,
		restart() { this.running = true; },
		stop() { this.running = false; },
		destroy() { this.destroyed = true; }
	})
};

// Svelte's renderer entry needs the custom-renderer condition, so bundle it the
// way build.mjs does instead of importing the sources directly.
const { outputFiles } = await build({
	stdin: {
		contents: `
			export { default as renderer } from './src/renderer.js';
			export { setHolder } from './src/qt.js';
			export { setColorScheme } from './src/tw.js';`,
		resolveDir: fileURLToPath(new URL('..', import.meta.url))
	},
	bundle: true,
	write: false,
	format: 'esm',
	platform: 'neutral',
	mainFields: ['module', 'main'],
	conditions: ['svelte-custom-renderer', 'production']
});
const { renderer, setHolder, setColorScheme } = await import(
	`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`
);
const parking = makeItem(null);
setHolder(parking);

function box(cls) {
	const el = renderer.createElement('box');
	renderer.setAttribute(el, 'class', cls);
	return el;
}

// Build parent > child the way Svelte does: assemble in a fragment, then move.
function mountTree(childClass) {
	const root = renderer.createFragment();
	root.item = makeItem(null);
	const fragment = renderer.createFragment();
	const child = box(childClass);
	renderer.insert(fragment, child, null);
	const parent = box('flex');
	renderer.insert(parent, child, null);
	renderer.insert(root, parent, null);
	return { root, parent, child };
}

for (const name of ['spin', 'pulse', 'bounce']) {
	test(`renderer: static animate-${name} survives mount and stops on unmount`, () => {
		const { parent, child } = mountTree(`animate-${name}`);
		const anim = child.twKeyframes;
		assert.ok(anim, 'animation survives the move out of the template fragment');
		assert.equal(anim.running, true);
		assert.equal(anim.destroyed, false);

		renderer.remove(parent);
		assert.equal(anim.running, false);
		assert.equal(anim.destroyed, true);
		assert.equal(child.twKeyframes, null);
		assert.equal(parent.item.parent, parking);
	});
}

test('renderer: static dark: classes follow the theme until unmount', () => {
	setColorScheme('light');
	const { parent, child } = mountTree('opacity-100 dark:opacity-50');
	setColorScheme('dark');
	assert.equal(child.item.opacity, 0.5);

	renderer.remove(parent);
	setColorScheme('light');
	assert.equal(child.item.opacity, 0.5);
	setColorScheme('dark');
});
