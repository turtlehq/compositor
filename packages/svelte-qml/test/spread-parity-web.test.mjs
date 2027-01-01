import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { mergeProps } from '../src/bits/merge-props.js';

function mockDomEl(tag = 'div') {
	const children = [];
	const attrs = new Map();
	const el = {
		tagName: tag.toUpperCase(),
		namespaceURI: 'http://www.w3.org/1999/xhtml',
		style: {},
		className: '',
		parentNode: null,
		children,
		childNodes: children,
		get firstChild() {
			return children[0] ?? null;
		},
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
		remove() {
			if (el.parentNode) el.parentNode.removeChild(el);
		},
		setAttribute(name, value) {
			if (name === 'class') {
				el.className = value == null ? '' : String(value);
				return;
			}
			if (value == null || value === false) attrs.delete(name);
			else attrs.set(name, value === true ? '' : String(value));
		},
		getAttribute(name) {
			if (name === 'class') return el.className || null;
			return attrs.has(name) ? attrs.get(name) : null;
		},
		hasAttribute(name) {
			if (name === 'class') return Boolean(el.className);
			return attrs.has(name);
		},
		removeAttribute(name) {
			if (name === 'class') el.className = '';
			else attrs.delete(name);
		},
		addEventListener() {},
		removeEventListener() {}
	};
	return el;
}

globalThis.document = {
	body: mockDomEl('body'),
	createElement(tag) {
		return mockDomEl(tag);
	},
	createTextNode(data) {
		return { nodeType: 3, nodeValue: data, parentNode: null };
	},
	createElementNS(ns, tag) {
		const el = mockDomEl(tag);
		el.namespaceURI = ns;
		return el;
	}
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
	conditions: ['svelte-custom-renderer', 'browser', 'production']
});
const { renderer } = await import(
	`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`
);

function applySpread(element, props) {
	for (const [key, value] of Object.entries(props)) {
		if (key.startsWith('on') && typeof value === 'function') {
			renderer.addEventListener(element, key.slice(2), value);
		} else if (value != null && value !== false) {
			renderer.setAttribute(element, key, value);
		}
	}
}

test('spread parity (web renderer): role, aria-*, data-*, tabindex, class', () => {
	const el = renderer.createElement('button');
	applySpread(
		el,
		mergeProps(
			{
				role: 'menuitem',
				'aria-label': 'Duplicate',
				'data-highlighted': '',
				'data-state': 'open',
				tabindex: 0,
				class: 'px-2 py-1 text-zinc-200'
			},
			{}
		)
	);

	assert.equal(renderer.getAttribute(el, 'role'), 'menuitem');
	assert.equal(renderer.getAttribute(el, 'aria-label'), 'Duplicate');
	assert.equal(renderer.getAttribute(el, 'data-highlighted'), '');
	assert.equal(renderer.getAttribute(el, 'data-state'), 'open');
	assert.equal(String(renderer.getAttribute(el, 'tabindex')), '0');
	assert.equal(renderer.getAttribute(el, 'class'), 'px-2 py-1 text-zinc-200');
});