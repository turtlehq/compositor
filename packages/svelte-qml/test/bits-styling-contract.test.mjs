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
	assert.match(POPOVER_CONTENT_MOTION, /(?:^|\s)transition(?:\s|$)/);
	assert.doesNotMatch(POPOVER_CONTENT_MOTION, /transition-all/);
});

test('tw.js: w-bits-anchor width var hook', () => {
	const tw = readFileSync(fileURLToPath(new URL('../src/tw.js', import.meta.url)), 'utf8');
	assert.match(tw, /bits-anchor/);
	assert.match(tw, /widthVar/);
	assert.match(tw, /resolveVar/);
});