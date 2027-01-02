import test, { after, afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

// A class that only changes paint or motion must not schedule a layout pass.
// Only classes that can move or resize a box may invalidate the layout cache.

function makeSignal() {
	const listeners = new Set();
	return {
		connect(fn) { listeners.add(fn); },
		disconnect(fn) { listeners.delete(fn); },
		emit(...args) { for (const fn of listeners) fn(...args); }
	};
}

function makeItem(type = 'Rectangle', parent = null, overrides = {}) {
	return Object.assign({
		type, parent, x: 0, y: 0, width: 0, height: 0, implicitWidth: 0, implicitHeight: 0,
		opacity: 1, scale: 1, rotation: 0, visible: true, enabled: true, clip: false,
		color: 'transparent', radius: 0, border: { width: 0, color: '#000000' },
		padding: 0, topPadding: 0, rightPadding: 0, bottomPadding: 0, leftPadding: 0,
		spacing: 0, transform: [], anchors: {
			fill: null, margins: 0, centerIn: null, horizontalCenter: null, verticalCenter: null
		}, layer: { enabled: false, effect: null },
		font: { family: 'Sans Serif', pixelSize: 14, weight: 400, italic: false, letterSpacing: 0, capitalization: 0, features: {} },
		lineHeight: 1, wrapMode: 0, elide: 3, text: '',
		widthChanged: makeSignal(), heightChanged: makeSignal(),
		activeFocusChanged: makeSignal(), destroy() {}
	}, overrides);
}

globalThis.Qt = {
	matrix4x4: (...v) => v,
	createComponent: (_module, type) => ({ status: 1, createObject: (parent) => makeItem(type, parent) }),
	createQmlObject: (qml) => ({
		qml, contentItem: makeItem('Item'), contentX: 0, contentY: 0, contentWidth: 0, contentHeight: 0,
		restart() {}, stop() {}, destroy() {}
	})
};

const { outputFiles } = await build({
	stdin: {
		contents: `
			export { default as renderer } from './src/renderer.js';
			export { setHolder } from './src/qt.js';
			export { flushLayout, onLayoutFlush, registerRoot, unregisterRoot } from './src/layout.js';`,
		resolveDir: fileURLToPath(new URL('..', import.meta.url))
	},
	bundle: true, write: false, format: 'esm', platform: 'neutral',
	mainFields: ['module', 'main'], conditions: ['svelte-custom-renderer', 'production']
});
const { renderer, setHolder, flushLayout, onLayoutFlush, registerRoot, unregisterRoot } = await import(
	`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`
);
setHolder(makeItem('Item'));
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

let root;
let runs = 0;
const stopListening = onLayoutFlush(() => runs++);

async function mount(cls, name = 'box') {
	for (const child of [...(root?.children ?? [])]) renderer.remove(child);
	const el = renderer.createElement(name);
	renderer.setAttribute(el, 'class', cls);
	renderer.insert(root, el, null);
	await tick();
	flushLayout();
	runs = 0;
	return el;
}

beforeEach(() => {
	if (root) unregisterRoot(root);
	root = renderer.createFragment();
	root.item = makeItem('Rectangle', null, { width: 320, height: 240 });
	registerRoot(root);
});

afterEach(() => {
	if (root) unregisterRoot(root);
	root = null;
});

test('class: transform, opacity, color and effects do not schedule layout', async () => {
	const el = await mount('flex w-10 h-10 translate-x-0 opacity-100 bg-red-500 shadow-md');
	assert.equal(el.item.height, 40);

	renderer.setAttribute(el, 'class', 'flex w-10 h-10 translate-x-4 opacity-50 bg-blue-500 shadow-lg');
	await tick();
	assert.equal(runs, 0, 'paint-only class change scheduled a layout pass');
	assert.equal(el.item.opacity, 0.5);
	assert.equal(el.item.color, '#3b82f6');
});

test('class: size, spacing, visibility and font metrics schedule layout', async () => {
	const el = await mount('w-10 h-10 p-2');
	renderer.setAttribute(el, 'class', 'w-10 h-20 p-2');
	await tick();
	assert.equal(runs, 1);
	assert.equal(el.item.height, 80);

	runs = 0;
	renderer.setAttribute(el, 'class', 'w-10 h-20 p-2 hidden');
	await tick();
	assert.equal(runs, 1);
	assert.equal(el.item.visible, false);

	const label = await mount('text-sm text-zinc-500', 'text');
	runs = 0;
	renderer.setAttribute(label, 'class', 'text-sm text-blue-500');
	await tick();
	assert.equal(runs, 0, 'a text color change scheduled a layout pass');
	renderer.setAttribute(label, 'class', 'text-xl text-blue-500');
	await tick();
	assert.equal(runs, 1, 'a text size change did not schedule layout');
});

test('class: setting the same class string again is ignored', async () => {
	const el = await mount('opacity-100 bg-red-500');
	el.item.color = '#010203';
	renderer.setAttribute(el, 'class', 'opacity-100 bg-red-500');
	await tick();
	assert.equal(el.item.color, '#010203', 'the unchanged class was reapplied');
	assert.equal(runs, 0);
});

test('attribute: setting the same geometry value again is ignored', async () => {
	const el = await mount('w-10 h-10');
	renderer.setAttribute(el, 'x', 12);
	await tick();
	assert.equal(runs, 1);

	runs = 0;
	renderer.setAttribute(el, 'x', 12);
	await tick();
	assert.equal(runs, 0, 'an unchanged x scheduled a layout pass');

	renderer.setAttribute(el, 'x', 20);
	await tick();
	assert.equal(runs, 1, 'a changed x did not schedule layout');
});

after(() => stopListening());
