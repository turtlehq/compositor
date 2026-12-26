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

test('mount-motion: dialog Root wires Presence to open', () => {
	const root = readFileSync(
		fileURLToPath(new URL('../src/bits/dialog/Root.svelte', import.meta.url)),
		'utf8',
	);
	assert.match(root, /presence\.setPresent\(open\)/);
	assert.match(root, /get presence\(\)/);
});

test('mount-motion: Portal gates on presence.mounted not raw open', () => {
	const portal = readFileSync(
		fileURLToPath(new URL('../src/bits/dialog/Portal.svelte', import.meta.url)),
		'utf8',
	);
	assert.doesNotMatch(portal, /\{#if ctx\.open\}/);
	assert.match(portal, /ctx\.presence\.mounted/);
});

test('mount-motion: Content exposes forceMount + child snippet', () => {
	const content = readFileSync(
		fileURLToPath(new URL('../src/bits/dialog/Content.svelte', import.meta.url)),
		'utf8',
	);
	assert.match(content, /forceMount/);
	assert.match(content, /open: ctx\.open/);
});

test('tw.js: data-[ending-style] variant matches empty attr', () => {
	assert.match(twSource, /data-\[/);
	// matchesVariant: presence of data-ending-style key
	const fn = twSource.slice(twSource.indexOf('function matchesVariant'));
	assert.ok(fn.includes("attrs?.[k]"));
});