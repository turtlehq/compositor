import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { MULTI_EFFECT_SHADOW, TAILWIND_BOX_SHADOW } from '../src/fx-tokens.js';

test('fx-tokens: shadow-2xl matches Tailwind CSS and softer QML opacity', () => {
	assert.equal(TAILWIND_BOX_SHADOW['2xl'], '0 25px 50px -12px rgb(0 0 0 / 0.25)');
	assert.equal(MULTI_EFFECT_SHADOW['2xl'].shadowOpacity, 0.25);
	assert.equal(MULTI_EFFECT_SHADOW['2xl'].shadowVerticalOffset, 14);
});

test('fx-tokens: the web page pins the same shadows', async () => {
	const html = await readFile(new URL('../web.html', import.meta.url), 'utf8');
	for (const [key, value] of Object.entries(TAILWIND_BOX_SHADOW)) {
		if (key !== 'none') assert.ok(html.includes(`'${value}'`), `shadow-${key}`);
	}
});

test('web: effect classes are left to Tailwind, so variants and combinations work', async () => {
	const { outputFiles } = await build({
		entryPoints: [new URL('../src/renderer-web.js', import.meta.url).pathname],
		bundle: true, write: false, format: 'esm', platform: 'neutral',
		mainFields: ['module', 'main'], conditions: ['svelte-custom-renderer', 'browser', 'production']
	});
	const el = {
		tagName: 'DIV', namespaceURI: 'http://www.w3.org/1999/xhtml', className: '', style: {},
		setAttribute() {}, removeAttribute() {}, addEventListener() {}, removeEventListener() {}
	};
	globalThis.document ??= { createElement: () => el, createElementNS: () => el };
	const { default: renderer } = await import(
		`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`
	);
	const box = renderer.createElement('box');
	const classes = 'hover:shadow-lg ring-2 shadow-md blur-sm saturate-0 backdrop-blur-md';
	renderer.setAttribute(box, 'class', classes);
	assert.equal(el.className, classes);
	for (const key of ['boxShadow', 'filter', 'backdropFilter']) assert.ok(!el.style[key], key);
});
