import test from 'node:test';
import assert from 'node:assert/strict';
import {
	mayPassthroughToQmlItem,
	QML_PASSTHROUGH_ATTRS,
} from '../src/renderer-qml-passthrough.js';

test('qml passthrough: exported QML_PASSTHROUGH_ATTRS matches mayPassthrough', () => {
	for (const name of QML_PASSTHROUGH_ATTRS) {
		assert.equal(mayPassthroughToQmlItem('box', name), true);
	}
});

test('qml passthrough: layout and anchors allowed', () => {
	assert.equal(mayPassthroughToQmlItem('box', 'x'), true);
	assert.equal(mayPassthroughToQmlItem('box', 'width'), true);
	assert.equal(mayPassthroughToQmlItem('button', 'objectName'), true);
	assert.equal(mayPassthroughToQmlItem('box', 'anchors.fill'), true);
	assert.equal(mayPassthroughToQmlItem('image', 'src'), true);
});

test('qml passthrough: DOM spread keys blocked from assign', () => {
	assert.equal(mayPassthroughToQmlItem('button', 'type'), false);
	assert.equal(mayPassthroughToQmlItem('button', 'role'), false);
	assert.equal(mayPassthroughToQmlItem('box', 'aria-label'), false);
});