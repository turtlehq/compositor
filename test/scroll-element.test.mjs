import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

// <scroll> draws its own frame, and its Flickable only gets declared properties.

const signal = { connect() {}, disconnect() {} };

function makeItem(type, parent) {
	return {
		type, parent, x: 0, y: 0, width: 0, height: 0, implicitWidth: 0, implicitHeight: 0,
		opacity: 1, scale: 1, rotation: 0, visible: true, enabled: true, clip: false,
		color: '#ffffff', radius: 0, border: { width: 1, color: '#000000' },
		transform: [], anchors: {}, layer: { enabled: false, effect: null },
		widthChanged: signal, heightChanged: signal, destroy() {}
	};
}

// Like a real QML object: assigning a property the source never declared throws.
function makeFlickable(qml) {
	const fl = {
		width: 0, height: 0, contentX: 0, contentY: 0, contentWidth: 0, contentHeight: 0,
		flickableDirection: 0, boundsBehavior: 0, contentItem: makeItem('ContentItem', null)
	};
	for (const [, name] of qml.matchAll(/property \w+ (\w+)/g)) fl[name] = null;
	return Object.seal(fl);
}

const wheelHandlers = [];
globalThis.Qt = {
	createComponent: (_module, type) => ({ status: 1, createObject: (parent) => makeItem(type, parent) }),
	createQmlObject: (qml) => {
		if (/\bFlickable \{/.test(qml)) return makeFlickable(qml);
		const object = { qml, restart() {}, stop() {}, destroy() {} };
		if (/\bWheelHandler \{/.test(qml)) wheelHandlers.push(object);
		return object;
	}
};

const { outputFiles } = await build({
	stdin: {
		contents: `
			export { default as renderer } from './src/renderer.js';
			export { setHolder } from './src/qt.js';
			export { snapFlickableToBounds } from './src/scroll-physics.js';`,
		resolveDir: fileURLToPath(new URL('..', import.meta.url))
	},
	bundle: true,
	write: false,
	format: 'esm',
	platform: 'neutral',
	mainFields: ['module', 'main'],
	conditions: ['svelte-custom-renderer', 'production']
});
const { renderer, setHolder, snapFlickableToBounds } = await import(
	`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`
);
setHolder(makeItem('Item', null));

function element(name, cls) {
	const el = renderer.createElement(name);
	if (cls) renderer.setAttribute(el, 'class', cls);
	return el;
}

test('scroll: <scroll> draws its background, border and radius', () => {
	const el = element('scroll', 'h-32 rounded-lg bg-zinc-900 border border-zinc-800');
	assert.equal(el.item.type, 'Rectangle');
	assert.equal(el.item.color, '#18181b');
	assert.equal(el.item.border.color, '#27272a');
	assert.equal(el.item.radius, 8);
});

test('scroll: <scroll> is transparent and scrollable without a class', () => {
	const el = element('scroll');
	assert.equal(el.item.color, 'transparent');
	assert.ok(el.scrollView);
	assert.notEqual(el.scrollView, el.item);
	const child = element('box');
	renderer.insert(el, child, null);
	assert.equal(child.item.parent, el.scrollView.contentItem);
});

for (const [label, name, cls] of [['<scroll>', 'scroll', 'h-32'], ['overflow-y-auto', 'box', 'h-32 overflow-y-auto']]) {
	test(`scroll: ${label} scrolls and snaps back without undeclared properties`, () => {
		const fl = element(name, cls).scrollView;
		Object.assign(fl, { width: 100, height: 100, contentWidth: 100, contentHeight: 300 });
		assert.equal(fl._sqOnWheel(-30, 0, 0, 0), true);
		assert.ok(fl.contentY > 0);
		fl.contentY = -20;
		snapFlickableToBounds(fl, 'y', Qt);
	});
}

test('scroll: the wheel handler scrolls its own view, 72px a notch', () => {
	const fl = element('scroll', 'h-32').scrollView;
	// In QML the handler's `parent` is the contentItem, which cannot scroll.
	const handler = wheelHandlers.at(-1);
	assert.equal(handler.view, fl);
	assert.doesNotMatch(handler.qml, /\bparent\b/);
	Object.assign(fl, { width: 100, height: 100, contentWidth: 100, contentHeight: 300 });
	assert.equal(fl._sqOnWheel(0, 0, -120, 0), true);
	assert.equal(fl.contentY, 72);
});

test('scroll: a view with nothing to scroll leaves the wheel to the page', () => {
	const fl = element('scroll', 'h-32').scrollView;
	Object.assign(fl, { width: 100, height: 100, contentWidth: 100, contentHeight: 100 });
	assert.equal(fl._sqOnWheel(0, 0, -120, 0), false);
	assert.equal(fl.contentY, 0);
});
