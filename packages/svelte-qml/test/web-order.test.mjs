import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

// The web renderer puts nodes where Svelte asks, not always at the end.

class FakeNode {
	constructor(tag, data) { Object.assign(this, { tag, data, childNodes: [], parentNode: null, style: {}, attributes: {} }); }
	insertBefore(node, ref) {
		node.remove();
		const at = ref ? this.childNodes.indexOf(ref) : this.childNodes.length;
		assert.notEqual(at, -1, 'reference node is not a child');
		this.childNodes.splice(at, 0, node);
		node.parentNode = this;
		return node;
	}
	appendChild(node) { return this.insertBefore(node, null); }
	removeChild(node) { node.remove(); return node; }
	remove() {
		if (!this.parentNode) return;
		this.parentNode.childNodes.splice(this.parentNode.childNodes.indexOf(this), 1);
		this.parentNode = null;
	}
	setAttribute(name, value) { this.attributes[name] = value; }
	getAttribute(name) { return this.attributes[name] ?? null; }
}
globalThis.document = {
	body: new FakeNode('body'),
	createElement: (tag) => new FakeNode(tag),
	createElementNS: (_ns, tag) => new FakeNode(tag),
	createTextNode: (data) => new FakeNode('#text', data)
};

const { outputFiles } = await build({
	stdin: {
		contents: `export { default as renderer } from './src/renderer-web.js';`,
		resolveDir: fileURLToPath(new URL('..', import.meta.url))
	},
	bundle: true,
	write: false,
	format: 'esm',
	platform: 'neutral',
	mainFields: ['module', 'main'],
	conditions: ['svelte-custom-renderer', 'production']
});
const { renderer } = await import(
	`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`
);

function named(id, tag = 'box') {
	const el = renderer.createElement(tag);
	el.item.id = id;
	return el;
}
const order = (el) => el.item.childNodes.map((n) => n.id ?? n.data);

test('web: a component inserted before an existing sibling comes first', () => {
	const row = named('row');
	const anchor = renderer.createComment('');
	renderer.insert(row, anchor, null);
	renderer.insert(row, named('buttons'), null);
	renderer.insert(row, named('tabs'), anchor);
	assert.deepEqual(order(row), ['tabs', 'buttons']);
});

test('web: a fragment of elements and text keeps its order', () => {
	const row = named('row');
	const last = named('last');
	renderer.insert(row, last, null);
	const fragment = renderer.createFragment();
	for (const node of [named('a'), renderer.createTextNode?.('b') ?? renderer.createText?.('b') ?? named('b'), named('c')]) {
		renderer.insert(fragment, node, null);
	}
	renderer.insert(row, fragment, last);
	assert.deepEqual(order(row), ['a', 'b', 'c', 'last']);
});

test('web: moving a node to the front reorders the DOM', () => {
	const row = named('row');
	const [a, b, c] = ['a', 'b', 'c'].map((id) => named(id));
	for (const node of [a, b, c]) renderer.insert(row, node, null);
	renderer.insert(row, c, a);
	assert.deepEqual(order(row), ['c', 'a', 'b']);
});
