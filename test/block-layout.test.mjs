import test from 'node:test';
import assert from 'node:assert/strict';
import { flushLayout, registerRoot, unregisterRoot } from '../src/layout.js';

// A <box> without `flex` or `grid` lays out like a CSS block.

const signal = { connect() {}, disconnect() {} };

function el(name, layout = {}, children = [], item = {}, attributes = {}) {
	return {
		type: 'element', name, attributes, layout, children,
		item: {
			x: 0, y: 0, width: 0, height: 0, implicitWidth: 0, implicitHeight: 0,
			visible: true, clip: false, widthChanged: signal, heightChanged: signal, ...item
		}
	};
}
const box = (layout, children, item) => el('box', layout, children, item);
const text = (implicitWidth, implicitHeight) => el('text', {}, [], { implicitWidth, implicitHeight });
const row = (children) => box({ display: 'flex', flexDirection: 'row', alignItems: 'center', width: 'full' }, children);
const chip = { paddingLeft: 8, paddingRight: 8, paddingTop: 2, paddingBottom: 2 };

function render(node, width, height) {
	const root = { type: 'fragment', children: [node], item: { width, height, widthChanged: signal, heightChanged: signal } };
	registerRoot(root);
	flushLayout();
	unregisterRoot(root);
}
const rect = ({ item }) => [item.x, item.y, item.width, item.height];

test('block: a padded box in a row is sized by its text', () => {
	const label = text(36, 15);
	const ring = box(chip, [label]);
	render(row([ring]), 400, 100);
	assert.deepEqual(rect(ring), [0, 0, 52, 19]);
	assert.deepEqual(rect(label), [8, 2, 36, 15]);
});

test('block: boxes stack and fill the width, texts share a line until it is full', () => {
	const a = box({ height: 20 }, []);
	const b = box({ height: 30, marginTop: 5 }, []);
	const words = [text(60, 15), text(60, 15), text(60, 15)];
	render(box({}, [a, b, ...words]), 150, 300);
	assert.deepEqual(rect(a), [0, 0, 150, 20]);
	assert.deepEqual(rect(b), [0, 25, 150, 30]);
	assert.deepEqual(words.map((w) => [w.item.x, w.item.y]), [[0, 55], [60, 55], [0, 70]]);
});

test('block: a button centers its content', () => {
	const label = text(40, 16);
	render(el('button', { width: 100, height: 40 }, [label]), 400, 100);
	assert.deepEqual(rect(label), [30, 12, 40, 16]);
});

test('block: children with an explicit x and y stay put and add no size', () => {
	const pinned = el('box', { width: 14, height: 14 }, [], { x: 70, y: 3 }, { x: 70, y: 3 });
	const outer = box(chip, [text(36, 15), pinned]);
	render(row([outer]), 400, 100);
	assert.deepEqual(rect(outer), [0, 0, 52, 19]);
	assert.deepEqual([pinned.item.x, pinned.item.y], [70, 3]);
});

test('block: an implicit size set on the box wins over its content', () => {
	const tab = box({}, [text(44, 14)], { implicitWidth: 68, implicitHeight: 28 });
	render(row([tab]), 400, 100);
	assert.deepEqual(rect(tab), [0, 0, 68, 28]);
});

test('block: h-full fills a box that has a height, set or stretched', () => {
	const fill = box({ height: 'full' }, [], {});
	fill.attributes.width = 102;
	const track = box({ width: 160, height: 6 }, [fill]);
	render(row([track]), 400, 100);
	assert.deepEqual(rect(fill), [0, 0, 102, 6]);

	const inner = box({ display: 'flex', flexDirection: 'column', height: 'full' }, [text(40, 15)]);
	const pane = box({ flexGrow: 1, flexShrink: 1, flexBasis: 0 }, [inner]);
	render(box({ display: 'flex', flexDirection: 'column', width: 'full', height: 'full' }, [pane]), 200, 300);
	assert.deepEqual(rect(inner), [0, 0, 200, 300]);
});

test('block: tall content overflows a fixed height instead of being squeezed', () => {
	const rows = [1, 2, 3].map(() => box({ height: 50 }, [], {}));
	const list = box({ display: 'flex', flexDirection: 'column' }, rows);
	render(box({ height: 60 }, [list]), 200, 300);
	assert.deepEqual(rect(list), [0, 0, 200, 150]);
	assert.deepEqual(rows.map((r) => r.item.height), [50, 50, 50]);
});

test('absolute: an x and y attribute place the child, over any inset class', () => {
	const absolute = { position: 'absolute', width: 14, height: 14 };
	const thumb = el('box', absolute, [], {}, { x: 93, y: 3 });
	const both = el('box', { ...absolute, right: 0, top: 0 }, [], {}, { x: 20 });
	const badge = el('box', { ...absolute, right: 0, top: 0 });
	render(box({ display: 'flex', width: 160, height: 20 }, [thumb, both, badge]), 400, 100);
	assert.deepEqual(rect(thumb), [93, 3, 14, 14]);
	assert.deepEqual(rect(both), [20, 0, 14, 14]);
	assert.deepEqual(rect(badge), [146, 0, 14, 14]);
});
