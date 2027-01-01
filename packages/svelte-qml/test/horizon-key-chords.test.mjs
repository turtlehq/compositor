import test from 'node:test';
import assert from 'node:assert/strict';

import { shortcutKey } from '../../../apps/compositor/src/model/key-chords.js';

test('shortcutKey resolves macOS Option chords from the physical code', () => {
	assert.equal(shortcutKey({ key: '≈', code: 'KeyX', altKey: true }), 'x');
	assert.equal(shortcutKey({ key: 'π', code: 'KeyP', altKey: true }), 'p');
	assert.equal(shortcutKey({ key: '∏', code: 'KeyP', altKey: true, shiftKey: true }), 'p');
	assert.equal(shortcutKey({ key: 'ƒ', code: 'KeyF', altKey: true }), 'f');
});

test('shortcutKey resolves punctuation, space and arrows from DOM codes', () => {
	assert.equal(shortcutKey({ key: '/', code: 'Slash' }), '/');
	assert.equal(shortcutKey({ key: ',', code: 'Comma' }), ',');
	assert.equal(shortcutKey({ key: '≤', code: 'Comma', altKey: true }), ',');
	assert.equal(shortcutKey({ key: ']', code: 'BracketRight' }), ']');
	assert.equal(shortcutKey({ key: ' ', code: 'Space' }), ' ');
	assert.equal(shortcutKey({ key: 'ArrowLeft', code: 'ArrowLeft' }), 'ArrowLeft');
});

test('shortcutKey falls back to ev.key when QML resolves chord keys itself', () => {
	assert.equal(shortcutKey({ key: 'x', code: 'x' }), 'x');
	assert.equal(shortcutKey({ key: 'Escape', code: 'Escape' }), 'Escape');
	assert.equal(shortcutKey({ key: ' ', code: ' ' }), ' ');
});
