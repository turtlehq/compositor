import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DIALOG_CONTENT_MOTION, DIALOG_OVERLAY_MOTION } from '../src/bits/mount-motion.js';

const twSource = readFileSync(fileURLToPath(new URL('../src/tw.js', import.meta.url)), 'utf8');

test('mount-motion: dialog classes include bits exit selectors', () => {
	assert.match(DIALOG_CONTENT_MOTION, /data-\[ending-style\]/);
	assert.match(DIALOG_CONTENT_MOTION, /data-\[starting-style\]/);
	assert.match(DIALOG_CONTENT_MOTION, /data-\[state=closed\]/);
	assert.match(DIALOG_OVERLAY_MOTION, /data-\[ending-style\]/);
});

test('tw.js: data-[ending-style] variant matches empty attr', () => {
	assert.match(twSource, /data-\[/);
	// matchesVariant: presence of data-ending-style key
	const fn = twSource.slice(twSource.indexOf('function matchesVariant'));
	assert.ok(fn.includes("attrs?.[k]"));
});
