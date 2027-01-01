import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

// Layout keeps what it knows about parts that didn't change. After any edit the
// result must match working everything out from scratch.

const signal = { connect() {}, disconnect() {} };
function makeItem(type, parent) {
	const item = {
		type, parent, x: 0, y: 0, width: 0, height: 0, implicitWidth: 0, implicitHeight: 0, text: '',
		opacity: 1, scale: 1, rotation: 0, visible: true, enabled: true, clip: false, font: {}, wrapMode: 0,
		color: '#ffffff', radius: 0, border: { width: 0, color: '#000000' }, baselineOffset: 14,
		transform: [], anchors: {}, layer: { enabled: false, effect: null },
		widthChanged: signal, heightChanged: signal, destroy() {}
	};
	if (type === 'Text') {
		// Wraps like real text: 8px a letter, 20px a line.
		Object.defineProperty(item, 'implicitWidth', { get: () => item.text.length * 8 });
		Object.defineProperty(item, 'implicitHeight', {
			get: () => 20 * Math.max(1, Math.ceil((item.text.length * 8) / Math.max(8, item.width || Infinity)))
		});
	}
	return item;
}
globalThis.Qt = {
	createComponent: (_m, type) => ({ status: 1, createObject: (parent) => makeItem(type, parent) }),
	createQmlObject: (qml) => ({
		...makeItem('Object', null), qml, contentItem: makeItem('ContentItem', null),
		contentX: 0, contentY: 0, contentWidth: 0, contentHeight: 0, restart() {}, stop() {}, setName() {}, setRole() {}, setDescription() {}
	})
};

const { outputFiles } = await build({
	stdin: {
		contents: `
			export { default as renderer } from './src/renderer.js';
			export { setHolder } from './src/qt.js';
			export { flushLayout, registerRoot } from './src/layout.js';`,
		resolveDir: fileURLToPath(new URL('..', import.meta.url))
	},
	bundle: true, write: false, format: 'esm', platform: 'neutral',
	mainFields: ['module', 'main'], conditions: ['svelte-custom-renderer', 'production']
});
const { renderer, setHolder, flushLayout, registerRoot } = await import(
	`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`
);
setHolder(makeItem('Item', null));

const CLASSES = [
	'flex flex-col gap-2', 'flex gap-3 p-2', 'flex flex-col p-4', 'p-3', 'flex items-center', 'w-1/2', 'flex-1 min-w-0',
	'flex flex-col flex-1 min-h-0', 'grid grid-cols-2 gap-2', 'h-full flex flex-col', 'shrink-0', 'flex justify-end', 'hidden',
	'absolute top-2 right-2', 'relative', 'max-w-[120px]', 'flex flex-wrap gap-1', 'h-20', 'w-full', 'flex flex-col justify-end'
];

function random(seed) {
	let s = seed;
	return (n) => {
		s = (s * 1103515245 + 12345) & 0x7fffffff;
		return Math.floor((s / 0x7fffffff) * n) % n;
	};
}

const settle = () => new Promise((done) => setTimeout(done, 0));
const words = (n) => 'word '.repeat(n + 1).trim();

function geometry(node, path = '0', out = []) {
	if (node.type === 'element') {
		const { x, y, width, height } = node.item;
		out.push(`${path} ${node.name}.${node.attributes.class}: ${x},${y} ${width}x${height} scroll ${node.scrollView?.contentHeight}`);
	}
	node.children?.forEach((c, i) => geometry(c, `${path}.${i}`, out));
	return out;
}

for (let seed = 1; seed <= 12; seed++) {
	test(`layout: random edits match a full layout (seed ${seed})`, async () => {
		const pick = random(seed * 7919);
		const root = renderer.createFragment();
		root.item = Object.assign(makeItem('Item', null), { width: 360, height: 640 });
		registerRoot(root);
		const boxes = [];
		const texts = [];

		const add = () => {
			const parent = boxes.length ? boxes[pick(boxes.length)] : root;
			const kind = boxes.length < 3 ? 0 : pick(3);
			const el = renderer.createElement(kind === 2 ? 'text' : kind === 1 && pick(3) === 0 ? 'scroll' : 'box');
			renderer.setAttribute(el, 'class', kind === 2 ? 'text-base' : CLASSES[pick(CLASSES.length)]);
			if (kind === 2) {
				const data = renderer.createText(words(pick(12)));
				renderer.insert(el, data, null);
				texts.push(data);
			} else boxes.push(el);
			renderer.insert(parent, el, null);
		};
		for (let i = 0; i < 25; i++) add();
		await settle();

		for (let step = 0; step < 60; step++) {
			const what = pick(5);
			if (what === 0) add();
			else if (what === 1) renderer.setAttribute(boxes[pick(boxes.length)], 'class', CLASSES[pick(CLASSES.length)]);
			else if (what === 2 && boxes.length > 4) {
				const el = boxes[boxes.length - 1];
				if (el.children.length === 0) {
					renderer.remove(el);
					boxes.pop();
				}
			} else if (texts.length) renderer.setText(texts[pick(texts.length)], words(pick(30)));
			await settle();
			const kept = geometry(root);
			flushLayout();
			const full = geometry(root);
			assert.deepEqual(kept, full, `step ${step}`);
		}
	});
}
