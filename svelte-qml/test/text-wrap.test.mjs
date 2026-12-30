import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { flushLayout, registerRoot, unregisterRoot } from '../src/layout.js';
import { resolveIcon } from '../src/icons/registry.js';

// Text wraps at the width it gets, and a wide child does not widen its column.

const signal = { connect() {}, disconnect() {} };

function el(name, layout = {}, children = [], item = {}) {
	return {
		type: 'element', name, attributes: {}, layout, children,
		item: {
			x: 0, y: 0, width: 0, height: 0, implicitWidth: 0, implicitHeight: 0,
			visible: true, clip: false, widthChanged: signal, heightChanged: signal, ...item
		}
	};
}
const col = (layout, children) => el('box', { display: 'flex', flexDirection: 'column', ...layout }, children);
const row = (layout, children) => el('box', { display: 'flex', flexDirection: 'row', ...layout }, children);

// Like a QML Text: the natural width is fixed, the height follows the set width.
function text(natural, { wrapMode = 1, layout = {} } = {}) {
	const node = el('text', layout, [], { implicitWidth: natural, wrapMode });
	Object.defineProperty(node.item, 'implicitHeight', {
		get() { return wrapMode && this.width > 0 ? 15 * Math.ceil(natural / this.width) : 15; }
	});
	return node;
}

function render(node, width, height) {
	const root = { type: 'fragment', children: [node], item: { width, height, widthChanged: signal, heightChanged: signal } };
	registerRoot(root);
	flushLayout();
	return {
		resize(w, h) { root.item.width = w; root.item.height = h; flushLayout(); },
		done() { unregisterRoot(root); }
	};
}
const size = ({ item }) => [item.width, item.height];

test('text: a long description wraps inside a fixed-width column', () => {
	const description = text(600);
	const footer = row({ justifyContent: 'flex-end' }, [el('box', { width: 60, height: 27 })]);
	const dialog = col({ width: 320, paddingLeft: 16, paddingRight: 16, paddingTop: 16, paddingBottom: 16 }, [description, footer]);
	const view = render(row({ width: 'full', alignItems: 'center' }, [dialog]), 886, 700);
	assert.deepEqual(size(description), [288, 45]);
	assert.deepEqual(size(footer), [288, 27]);
	assert.deepEqual(size(dialog), [320, 104]);
	assert.equal(footer.children[0].item.x, 228);
	view.done();
});

test('text: a fractional natural width does not cost a second line', () => {
	const label = text(36.3);
	const chip = row({ paddingLeft: 8, paddingRight: 8 }, [label]);
	const view = render(row({ alignItems: 'center' }, [chip]), 400, 100);
	assert.deepEqual(size(label), [37, 15]);
	assert.deepEqual(size(chip), [53, 15]);
	view.done();
});

test('text: truncate and nowrap stay on one line', () => {
	const label = text(600, { wrapMode: 0 });
	const view = render(col({ width: 200 }, [label]), 400, 100);
	assert.deepEqual(size(label), [200, 15]);
	view.done();
});

test('flex: a wide child overflows its column without widening the others', () => {
	const wide = el('box', { width: 500, height: 10 });
	const other = el('box', { height: 10 });
	const view = render(col({ width: 200 }, [wide, other]), 800, 100);
	assert.deepEqual([wide.item.width, other.item.width], [500, 200]);
	view.done();
});

test('divider: stays 1px after its column was squeezed', () => {
	// The text cannot shrink, so the divider would have to give up its height.
	const divider = el('divider', {}, [], { height: 1 });
	const view = render(col({ width: 'full', height: 'full' }, [text(50), divider]), 200, 200);
	view.resize(200, 10);
	view.resize(200, 200);
	assert.deepEqual(size(divider), [200, 1]);
	view.done();
});

test('icons: every icon named in the examples and components exists', () => {
	const missing = [];
	for (const dir of ['../examples/', '../src/bits/']) {
		const url = new URL(dir, import.meta.url);
		for (const file of readdirSync(url).filter((f) => f.endsWith('.svelte'))) {
			for (const [, name] of readFileSync(new URL(file, url), 'utf8').matchAll(/<icon\s+name="([^"]+)"/g)) {
				if (!resolveIcon(name)) missing.push(`${file}: ${name}`);
			}
		}
	}
	assert.deepEqual(missing, []);
});
