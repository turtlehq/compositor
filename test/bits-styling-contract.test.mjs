import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { setElementCssVars, applyElementCssVars } from '../src/bits/sync-css-vars.js';
import { POPOVER_CONTENT_MOTION } from '../src/bits/mount-motion.js';

test('sync-css-vars: merges and applies to DOM style', () => {
	const props = {};
	const item = {
		style: {
			setProperty(name, value) {
				props[name] = value;
			},
		},
	};
	const element = { item, cssVars: {} };
	setElementCssVars(element, { '--bits-anchor-width': '120px' });
	assert.equal(element.cssVars['--bits-anchor-width'], '120px');
	assert.equal(props['--bits-anchor-width'], '120px');
	applyElementCssVars({ item, cssVars: { '--bits-anchor-width': '80px' } });
	assert.equal(props['--bits-anchor-width'], '80px');
});

test('mount-motion: popover content motion includes exit attrs', () => {
	assert.match(POPOVER_CONTENT_MOTION, /data-\[ending-style\]/);
	assert.match(POPOVER_CONTENT_MOTION, /data-\[starting-style\]/);
});

function readSvelte(rel) {
	return readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
}

test('popover: Presence + portal mounted gate + content data attrs', () => {
	const root = readSvelte('../src/bits/popover/Root.svelte');
	const portal = readSvelte('../src/bits/popover/Portal.svelte');
	const content = readSvelte('../src/bits/popover/Content.svelte');
	assert.match(root, /presence\.setPresent\(open\)/);
	assert.match(portal, /ctx\.presence\.mounted/);
	assert.match(content, /data-starting-style/);
	assert.match(content, /data-ending-style/);
	assert.match(content, /syncAnchorWidthVar/);
	assert.match(content, /POPOVER_CONTENT_MOTION/);
});

test('tw.js: w-bits-anchor width var hook', () => {
	const tw = readFileSync(fileURLToPath(new URL('../src/tw.js', import.meta.url)), 'utf8');
	assert.match(tw, /bits-anchor/);
	assert.match(tw, /widthVar/);
	assert.match(tw, /resolveVar/);
});