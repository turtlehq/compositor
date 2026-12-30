import test from 'node:test';
import assert from 'node:assert/strict';
import { flushLayout, registerRoot, unregisterRoot } from '../src/layout.js';

// CSS `min-height: auto` and free-space sharing on the flex main axis.

const signal = { connect() {}, disconnect() {} };

function el(layout = {}, children = [], item = {}) {
	return {
		type: 'element', name: 'box', attributes: {}, layout, children,
		item: {
			x: 0, y: 0, width: 0, height: 0, implicitWidth: 0, implicitHeight: 0,
			visible: true, clip: false, widthChanged: signal, heightChanged: signal, ...item
		}
	};
}
const text = (implicitWidth, implicitHeight) => el({}, [], { implicitWidth, implicitHeight });
const col = (layout, children, item) => el({ display: 'flex', flexDirection: 'column', ...layout }, children, item);
const row = (layout, children) => el({ display: 'flex', flexDirection: 'row', ...layout }, children);
const flex1 = { flexGrow: 1, flexShrink: 1, flexBasis: 0 };
const full = { width: 'full', height: 'full' };

function render(node, width, height) {
	const root = { type: 'fragment', children: [node], item: { width, height, widthChanged: signal, heightChanged: signal } };
	registerRoot(root);
	flushLayout();
	return {
		resize(w, h) { root.item.width = w; root.item.height = h; flushLayout(); },
		done() { unregisterRoot(root); }
	};
}
const heights = (...nodes) => nodes.map((n) => n.item.height);

test('flex: a flex-1 column in a scrolling page keeps its content height', () => {
	const sections = [1, 2, 3].map(() => col({ rowGap: 10 }, [text(80, 20), el({ height: 170 })]));
	const page = col({ ...flex1 }, sections);
	const app = col({ ...full, scrollY: true }, [page], { clip: true });
	app.scrollView = {};
	const view = render(app, 400, 300);
	assert.deepEqual(heights(...sections), [200, 200, 200]);
	assert.equal(page.item.height, 600);
	assert.equal(app.scrollView.contentHeight, 600);
	view.done();
});

test('flex: a scrolling item takes all the shrink, its siblings keep their content', () => {
	const header = text(80, 20);
	const list = col({ scrollY: true }, [el({ height: 1000 })], { clip: true });
	const footer = text(80, 30);
	const view = render(col(full, [header, list, footer]), 400, 200);
	assert.deepEqual(heights(header, list, footer), [20, 150, 30]);
	view.done();
});

test('flex: min-h-0 and overflow-hidden opt out of the content floor', () => {
	const open = col({ ...flex1, minHeight: 0 }, [el({ height: 500 })]);
	const clipped = col({ ...flex1 }, [el({ height: 500 })], { clip: true });
	const view = render(col(full, [open, clipped]), 400, 200);
	assert.deepEqual(heights(open, clipped), [100, 100]);
	view.done();
});

test('flex: an explicit height shrinks, but only down to its content', () => {
	const tall = col({ height: 300 }, [text(80, 120)]);
	const view = render(col(full, [tall]), 400, 200);
	assert.equal(tall.item.height, 200);
	view.resize(400, 50);
	assert.equal(tall.item.height, 120);
	view.done();
});

test('flex: an empty flex-1 box follows the window back down', () => {
	const fill = el({ ...flex1 });
	const wrapper = col({ ...flex1 }, [fill]);
	const view = render(col(full, [wrapper]), 400, 200);
	view.resize(400, 900);
	assert.deepEqual(heights(wrapper, fill), [900, 900]);
	view.resize(400, 200);
	assert.deepEqual(heights(wrapper, fill), [200, 200]);
	view.done();
});

test('flex: text in a row still shrinks below its unwrapped width', () => {
	const label = text(900, 20);
	const view = render(row(full, [label]), 400, 200);
	assert.equal(label.item.width, 400);
	view.done();
});

test('flex: space an item cannot use because of its max goes to the others', () => {
	const capped = el({ ...flex1, maxWidth: 50 });
	const rest = el({ ...flex1 });
	const view = render(row(full, [capped, rest]), 400, 200);
	assert.deepEqual([capped.item.width, rest.item.width], [50, 350]);
	view.done();
});
