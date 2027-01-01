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
			export { flushLayout, registerRoot, unregisterRoot } from './src/layout.js';
			export { LIBRARY_WHEEL_STEP, Phase } from './src/scroll-physics.js';`,
		resolveDir: fileURLToPath(new URL('..', import.meta.url))
	},
	bundle: true,
	write: false,
	format: 'esm',
	platform: 'neutral',
	mainFields: ['module', 'main'],
	conditions: ['svelte-custom-renderer', 'production']
});
const { renderer, setHolder, flushLayout, registerRoot, unregisterRoot, LIBRARY_WHEEL_STEP, Phase } = await import(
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

// Run the view's frames (its FrameAnimation, in QML) until it settles.
function settle(fl, now) {
	for (let i = 0; i < 600 && fl._sqScroller.frame(1 / 60, (now += 1000 / 60)); i++);
}

for (const [label, name, cls] of [['<scroll>', 'scroll', 'h-32'], ['overflow-y-auto', 'box', 'h-32 overflow-y-auto']]) {
	test(`scroll: ${label} scrolls, stretches and rebounds without undeclared properties`, () => {
		const fl = element(name, cls).scrollView;
		Object.assign(fl, { width: 100, height: 100, contentWidth: 100, contentHeight: 300 });
		// The Flickable is sealed like a QML object: any undeclared write throws here.
		const s = fl._sqScroller;
		s.wheel({ phase: Phase.begin, now: 0 });
		assert.equal(s.wheel({ phase: Phase.update, pixelY: -30, now: 8 }), true);
		assert.ok(fl.contentY > 0);
		// Pull past the top, let go, and it springs back.
		fl.contentY = 0;
		s.wheel({ phase: Phase.update, pixelY: 40, now: 200 });
		assert.ok(fl._sqStretchY > 0);
		s.wheel({ phase: Phase.end, now: 500 });
		settle(fl, 500);
		assert.equal(fl._sqStretchY, 0);
	});
}

test('scroll: a wheel notch glides its own view one library step', () => {
	const fl = element('scroll', 'h-32').scrollView;
	Object.assign(fl, { width: 100, height: 100, contentWidth: 100, contentHeight: 300 });
	assert.equal(fl._sqScroller.wheel({ phase: Phase.none, angleY: -120, now: 0 }), true);
	settle(fl, 0);
	assert.ok(Math.abs(fl.contentY - LIBRARY_WHEEL_STEP) < 0.75, `ended at ${fl.contentY}`);
});

test('scroll: a view with nothing to scroll leaves the wheel to the page', () => {
	const fl = element('scroll', 'h-32').scrollView;
	Object.assign(fl, { width: 100, height: 100, contentWidth: 100, contentHeight: 100 });
	assert.equal(fl._sqScroller.wheel({ phase: Phase.none, angleY: -120, now: 0 }), false);
	assert.equal(fl._sqScroller.wheel({ phase: Phase.update, pixelY: -10, now: 8 }), false);
	assert.equal(fl.contentY, 0);
});

test('scroll: overflow-y-auto scrolls only vertically; overflow-scroll keeps its bar', () => {
	const auto = element('box', 'h-32 overflow-y-auto').scrollView;
	assert.equal(auto._sqOverflowX, 0);
	assert.equal(auto._sqOverflowY, 1);
	assert.equal(auto.flickableDirection, 2);
	const always = element('box', 'h-32 overflow-scroll').scrollView;
	assert.equal(always._sqOverflowX, 2);
	assert.equal(always._sqOverflowY, 2);
	const bare = element('box', 'h-32 overflow-y-auto scrollbar-none').scrollView;
	assert.equal(bare._sqBars, false);
});

test('scroll: a flex column taller than the view keeps its full height', () => {
	const root = renderer.createFragment();
	root.item = Object.assign(makeItem('Item', null), { width: 300, height: 200 });
	const scroll = element('scroll', 'flex flex-col h-[200px] w-[300px]');
	const message = element('box', 'flex flex-col shrink-0');
	for (let i = 0; i < 3; i++) renderer.insert(message, element('box', 'h-[150px]'), null);
	renderer.insert(scroll, message, null);
	renderer.insert(root, scroll, null);
	registerRoot(root);
	flushLayout();
	assert.equal(message.item.height, 450);
	assert.equal(scroll.scrollView.contentHeight, 450);
	unregisterRoot(root);
});

test('layout: nesting does not multiply how often text is measured', async () => {
	const reads = async (depth) => {
		const root = renderer.createFragment();
		root.item = Object.assign(makeItem('Item', null), { width: 300, height: 200 });
		let parent = root;
		for (let i = 0; i < depth; i++) {
			const box = element('box', 'flex flex-col');
			renderer.insert(parent, box, null);
			parent = box;
		}
		const text = element('text', 'text-base');
		let count = 0;
		Object.defineProperty(text.item, 'implicitWidth', { get: () => (count++, 40) });
		renderer.insert(parent, text, null);
		registerRoot(root);
		count = 0;
		await new Promise((done) => setTimeout(done, 0));
		unregisterRoot(root);
		return count;
	};
	const shallow = await reads(2);
	const deep = await reads(8);
	assert.ok(shallow > 0 && deep <= shallow * 4, `${shallow} reads at depth 2, ${deep} at depth 8`);
});
