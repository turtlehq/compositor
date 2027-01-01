import test from 'node:test';
import assert from 'node:assert/strict';
import { noGlassFromArgs, noGlassFromSearch } from '../src/no-glass.js';

test('QML --no-glass is read from the argument list', () => {
	assert.equal(noGlassFromArgs(['qml', 'main.qml', '--', '--no-glass']), true);
	assert.equal(noGlassFromArgs(['qml', 'main.qml']), false);
	assert.equal(noGlassFromArgs(null), false);
});

test('web ?no-glass is read from the page search', () => {
	assert.equal(noGlassFromSearch('?no-glass'), true);
	assert.equal(noGlassFromSearch('no-glass'), true);
	assert.equal(noGlassFromSearch(''), false);
	assert.equal(noGlassFromSearch('?foo=1'), false);
});
