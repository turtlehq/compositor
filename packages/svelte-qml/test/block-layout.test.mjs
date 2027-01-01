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
// A small text: its baseline is 12px down, 6 above the one of the 24px line.
const text = (implicitWidth, implicitHeight) => el('text', {}, [], { implicitWidth, implicitHeight, baselineOffset: 12 });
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
	assert.deepEqual(rect(ring), [0, 0, 52, 28]);
	assert.deepEqual(rect(label), [8, 8, 36, 15]);
});

test('block: boxes stack and fill the width, texts share a line until it is full', () => {
	const a = box({ height: 20 }, []);
	const b = box({ height: 30, marginTop: 5 }, []);
	const words = [text(60, 15), text(60, 15), text(60, 15)];
	render(box({}, [a, b, ...words]), 150, 300);
	assert.deepEqual(rect(a), [0, 0, 150, 20]);
	assert.deepEqual(rect(b), [0, 25, 150, 30]);
	assert.deepEqual(words.map((w) => [w.item.x, w.item.y]), [[0, 61], [60, 61], [0, 85]]);
});

test('block: a button centers its content', () => {
	const label = text(40, 16);
	render(el('button', { width: 100, height: 40 }, [label]), 400, 100);
	assert.deepEqual(rect(label), [30, 14, 40, 16]);
});

test('block: children with an explicit x and y stay put and add no size', () => {
	const pinned = el('box', { width: 14, height: 14 }, [], { x: 70, y: 3 }, { x: 70, y: 3 });
	const outer = box(chip, [text(36, 15), pinned]);
	render(row([outer]), 400, 100);
	assert.deepEqual(rect(outer), [0, 0, 52, 28]);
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

test('border: takes up space around the content', () => {
	const label = text(40, 16);
	const chip = box({ display: 'flex', borderWidth: 1, paddingLeft: 12, paddingRight: 12, paddingTop: 6, paddingBottom: 6 }, [label]);
	const bar = box({ display: 'flex', sideBorders: { l: 4 }, paddingLeft: 10 }, [text(40, 16)]);
	render(row([chip, bar]), 400, 100);
	assert.deepEqual(rect(chip).slice(2), [66, 30]);
	assert.deepEqual(rect(label), [13, 7, 40, 16]);
	assert.equal(bar.item.width, 54);
	assert.equal(bar.children[0].item.x, 14);
});

test('border: an absolute child is placed inside it', () => {
	const dot = box({ position: 'absolute', right: 0, top: 0, width: 10, height: 10 });
	render(box({ display: 'flex', borderWidth: 2, width: 100, height: 40 }, [dot]), 400, 100);
	assert.deepEqual(rect(dot), [88, 2, 10, 10]);
});

test('border: a scroll area sits inside it and still scrolls to the end', () => {
	const item = box({ height: 200 });
	const list = box({ display: 'flex', flexDirection: 'column', scrollY: true, borderWidth: 1, paddingLeft: 8, paddingTop: 8, paddingBottom: 8, width: 100, height: 60 }, [item], { clip: true });
	list.scrollView = { anchors: {} };
	render(list, 400, 300);
	const { anchors, contentHeight } = list.scrollView;
	assert.deepEqual([anchors.topMargin, anchors.bottomMargin, anchors.leftMargin], [1, 1, 1]);
	assert.deepEqual([item.item.x, item.item.y], [8, 8]);
	assert.equal(contentHeight, 216);
});

test('block: flex buttons get a line each and keep their own width, inline-flex ones share it', () => {
	const flex = [0, 1].map(() => el('button', { display: 'flex', height: 20 }, [text(40, 16)]));
	const inline = [0, 1].map(() => el('button', { display: 'flex', inline: true, height: 20 }, [text(40, 16)]));
	render(box({}, [...flex, ...inline]), 200, 300);
	assert.deepEqual(flex.map(rect), [[0, 0, 40, 20], [0, 20, 40, 20]]);
	assert.deepEqual(inline.map((b) => b.item.x), [0, 40]);
	assert.equal(inline[0].item.y, inline[1].item.y);
});

test('flex: a column with a max-height is only as tall as its flex-1 child needs', () => {
	const panel = (rows) => {
		const list = box({ flexGrow: 1, flexShrink: 1, flexBasis: 0, minHeight: 0, scrollY: true, display: 'flex', flexDirection: 'column' },
			Array.from({ length: rows }, () => box({ height: 20, flexShrink: 0 })));
		return box({ position: 'absolute', display: 'flex', flexDirection: 'column', width: 100, maxHeight: 100 }, [list]);
	};
	const short = panel(3);
	render(box({ width: 300, height: 400 }, [short]), 300, 400);
	assert.equal(short.item.height, 60);
	assert.equal(short.children[0].item.height, 60);
	const long = panel(12);
	render(box({ width: 300, height: 400 }, [long]), 300, 400);
	assert.equal(long.item.height, 100);
	assert.equal(long.children[0].item.height, 100);
});

test('absolute: a column keeps the height of its content in a box that is lower', () => {
	const rows = () => Array.from({ length: 3 }, () => box({ height: 20 }));
	const panel = box({ position: 'absolute', left: 0, top: 0, display: 'flex', flexDirection: 'column', width: 100 }, rows());
	const filled = box({ position: 'absolute', left: 0, top: 0, bottom: 0, display: 'flex', flexDirection: 'column', width: 100 }, rows());
	render(box({ width: 300, height: 400 }, [box({ display: 'flex', position: 'relative', width: 200, height: 30 }, [panel, filled])]), 300, 400);
	assert.equal(panel.item.height, 60);
	assert.equal(filled.item.height, 30);
});

test('absolute: placed and sized the same in a box that has nothing else in it', () => {
	const panel = box({ position: 'absolute', right: 5, top: 7, display: 'flex', flexDirection: 'column', width: 100 }, [box({ height: 20 }), box({ height: 20 })]);
	render(box({ width: 300, height: 400 }, [box({ position: 'relative', width: 200, height: 30 }, [panel])]), 300, 400);
	assert.deepEqual(rect(panel), [95, 7, 100, 40]);
});

test('absolute: a page with nothing else in it still has its own size', () => {
	const page = box({ width: 'full', height: 'full' }, [box({ position: 'absolute', left: 5, top: 7, width: 10, height: 10 })]);
	render(page, 300, 400);
	assert.deepEqual(rect(page), [0, 0, 300, 400]);
	assert.deepEqual(rect(page.children[0]), [5, 7, 10, 10]);
});
