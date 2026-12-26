import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
	SURFACE_BODY,
	SURFACE_CAPTION,
	INLINE_ICON_BUTTON,
} from '../src/bits/surface-layout.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

globalThis.Qt = {
	matrix4x4(...vals) {
		return vals;
	},
	fontHeight: () => 16,
	createQmlObject() {
		return { destroy() {} };
	},
};

function makeSignal() {
	const listeners = new Set();
	return {
		connect(fn) {
			listeners.add(fn);
		},
		disconnect(fn) {
			listeners.delete(fn);
		},
	};
}

function createMockTextItem() {
	return {
		_type: 'Text',
		horizontalAlignment: 1,
		verticalAlignment: 32,
		color: '#000000',
		font: { pixelSize: 14 },
		widthChanged: makeSignal(),
		heightChanged: makeSignal(),
	};
}

const { applyClasses } = await import('../src/tw.js');

function assign(element, key, value) {
	const item = element.item;
	if (key === 'class') return;
	if (key.startsWith('font.')) {
		const sub = key.slice(5);
		item.font ??= {};
		item.font[sub] = value;
		return;
	}
	item[key] = value;
}

function applyClassString(el, cls) {
	el.attributes.class = cls;
	applyClasses(el, assign);
}

test('surface-layout: SURFACE_BODY maps to left align and full width on text', () => {
	const el = {
		type: 'element',
		name: 'text',
		item: createMockTextItem(),
		attributes: {},
		layout: {},
		children: [],
	};
	applyClassString(el, SURFACE_BODY);
	assert.equal(el.item.horizontalAlignment, 1);
	assert.equal(el.layout.width, 'full');
	assert.match(el.item.color, /^#/);
});

test('surface-layout: SURFACE_CAPTION maps to center align on text', () => {
	const el = {
		type: 'element',
		name: 'text',
		item: createMockTextItem(),
		attributes: {},
		layout: {},
		children: [],
	};
	applyClassString(el, SURFACE_CAPTION);
	assert.equal(el.item.horizontalAlignment, 4);
	assert.equal(el.layout.width, 'full');
});

test('surface-layout: INLINE_ICON_BUTTON enables flex without extra tokens', () => {
	const el = {
		type: 'element',
		name: 'button',
		item: { widthChanged: makeSignal(), heightChanged: makeSignal() },
		attributes: {},
		layout: {},
		children: [],
	};
	applyClassString(el, INLINE_ICON_BUTTON);
	assert.equal(el.layout.display, 'flex');
	assert.equal(el.layout.flexShrink, 0);
});

test('surface-layout: dialog title row uses flex justify-between and inline-flex close', () => {
	const title = readFileSync(join(root, 'src/bits/dialog/Title.svelte'), 'utf8');
	const close = readFileSync(join(root, 'src/bits/dialog/Close.svelte'), 'utf8');
	assert.match(title, /justify-between/);
	assert.match(title, /class="flex flex-1 min-w-0 items-center justify-between/);
	assert.match(close, /INLINE_ICON_BUTTON/);
	const layout = readFileSync(join(root, 'src/bits/surface-layout.js'), 'utf8');
	assert.match(layout, /shrink-0/);
});