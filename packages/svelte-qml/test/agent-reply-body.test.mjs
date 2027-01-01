import test from 'node:test';
import assert from 'node:assert/strict';
import { replySegments } from '../examples/agent/reply-body.js';

test('replySegments: plain text stays one markdown segment', () => {
	assert.deepEqual(replySegments('Hello **world**'), [{ type: 'markdown', text: 'Hello **world**' }]);
});

test('replySegments: splits fenced code from prose', () => {
	const parts = replySegments('Before\n\n```json\n{"ok":true}\n```\n\nAfter');
	assert.equal(parts.length, 3);
	assert.equal(parts[0].type, 'markdown');
	assert.equal(parts[1].type, 'code');
	assert.equal(parts[1].lang, 'json');
	assert.equal(parts[1].code, '{"ok":true}');
	assert.match(parts[2].text, /After/);
});