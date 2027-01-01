import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

function mockDomEl(tag = 'div') {
	const children = [];
	const el = {
		tagName: tag.toUpperCase(),
		namespaceURI: 'http://www.w3.org/1999/xhtml',
		style: {},
		className: '',
		parentNode: null,
		children,
		childNodes: children,
		get firstChild() { return children[0] ?? null; },
		appendChild(c) {
			if (c.parentNode) c.parentNode.removeChild(c);
			children.push(c);
			c.parentNode = el;
			return c;
		},
		removeChild(c) {
			const i = children.indexOf(c);
			if (i >= 0) children.splice(i, 1);
			c.parentNode = null;
			return c;
		},
		remove() { if (el.parentNode) el.parentNode.removeChild(el); },
		setAttribute() {},
		getAttribute() { return null; },
		hasAttribute() { return false; },
		removeAttribute() {},
		addEventListener() {},
		removeEventListener() {}
	};
	return el;
}

function mockText(data) {
	return { nodeType: 3, nodeValue: data, parentNode: null };
}

globalThis.document = {
	body: mockDomEl('body'),
	createElement(tag) { return mockDomEl(tag); },
	createTextNode(data) { return mockText(data); },
	createElementNS(ns, tag) {
		const el = mockDomEl(tag);
		el.namespaceURI = ns;
		return el;
	}
};

const { outputFiles } = await build({
	stdin: {
		contents: `export { default as renderer, setOverlay } from './src/renderer-web.js';`,
		resolveDir: fileURLToPath(new URL('..', import.meta.url))
	},
	bundle: true,
	write: false,
	format: 'esm',
	platform: 'neutral',
	mainFields: ['module', 'main'],
	conditions: ['svelte-custom-renderer', 'production']
});
const { renderer, setOverlay } = await import(
	`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`
);

test('portal: web logical tree keeps portal child while DOM mounts to overlay', () => {
	const overlay = mockDomEl('overlay');
	setOverlay(overlay);

	const parent = renderer.createFragment();
	const portal = renderer.createElement('portal');
	const backdrop = renderer.createElement('box');
	renderer.insert(portal, backdrop, null);
	renderer.insert(parent, portal, null);

	assert.equal(parent.children.length, 1);
	assert.equal(parent.children[0], portal);
	assert.equal(portal.children.length, 1);
	assert.equal(backdrop.item.parentNode, portal.item);
	assert.equal(portal.item.parentNode, overlay);

	assert.doesNotThrow(() => renderer.getFirstChild(portal));
	assert.equal(renderer.getFirstChild(portal), backdrop);

	renderer.remove(portal);
	assert.equal(parent.children.length, 0);

	renderer.insert(parent, portal, null);
	renderer.insert(portal, backdrop, null);
	assert.equal(parent.children[0], portal);
	assert.equal(renderer.getFirstChild(portal), backdrop);
});