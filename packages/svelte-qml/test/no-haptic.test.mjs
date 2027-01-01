import test from 'node:test';
import assert from 'node:assert/strict';
import { noHapticFromArgs, noHapticFromSearch } from '../src/no-haptic.js';

test('QML --no-haptic is read from the argument list', () => {
	assert.equal(noHapticFromArgs(['qml', 'main.qml', '--', '--no-haptic']), true);
	assert.equal(noHapticFromArgs(['qml', 'main.qml']), false);
	assert.equal(noHapticFromArgs(null), false);
});

test('web ?no-haptic is read from the page search', () => {
	assert.equal(noHapticFromSearch('?no-haptic'), true);
	assert.equal(noHapticFromSearch('no-haptic'), true);
	assert.equal(noHapticFromSearch(''), false);
	assert.equal(noHapticFromSearch('?foo=1'), false);
});
