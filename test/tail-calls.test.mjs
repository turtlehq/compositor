import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { HELPER, keepLastAssignments } from '../tail-calls.mjs';

// Each sets o.p to 1 and gives 1 back.
const FORMS = [
	'() => o.p = f()',
	'() => (o.p = o.p.concat([1])).length',
	'function () { return o.p = f() }',
	'() => (0, o.p = f())',
	'() => o.p = o.q = f()',
	'() => f ? o.p = f() : 0',
	'() => f && (o.p = f ? f() : 0)',
	'() => { const inner = () => o.p = f(); return o.p = inner() }',
	'() => o.p = (() => o.q = f())()',
	'() => o.p = 1'
];
const source = `${HELPER}
const f = () => 1;
export const results = [];
${FORMS.map((form) => `{ const o = { p: [] }; const got = (${form})(); results.push(got === 1 && (o.p === 1 || o.p.length === 1)) }`).join('\n')}
`;

test('tail calls: only assignments that end in a call are changed', () => {
	assert.equal(keepLastAssignments('const a = () => (b.c = d());').code, 'const a = () => (__set(b.c = d()));');
	const same = 'const a = () => (b.c = 1);\nfunction e() { b.c = d(); return d(); }\nconst g = () => h(b.c = d());\n';
	assert.deepEqual(keepLastAssignments(same), { code: same, count: 0 });
});

test('tail calls: what is changed does the same, in Node and in Qt', async () => {
	const { code } = keepLastAssignments(source);
	await mkdir('dist/tail-calls', { recursive: true });
	await writeFile('dist/tail-calls/forms.mjs', code);
	await writeFile(
		'dist/tail-calls/tst_forms.qml',
		'import QtTest\nimport "forms.mjs" as Forms\nTestCase { name: "Forms"; function test_forms() { compare(Forms.results.join(), "' + FORMS.map(() => true).join() + '") } }\n'
	);
	const { results } = await import('../dist/tail-calls/forms.mjs');
	assert.deepEqual(results, FORMS.map(() => true));
	const { stdout, stderr } = await promisify(execFile)('qmltestrunner', ['-input', 'dist/tail-calls/tst_forms.qml'], {
		env: { ...process.env, QT_QPA_PLATFORM: 'offscreen', QT_FORCE_STDERR_LOGGING: '1' }
	});
	assert.match(stdout + stderr, /, 0 failed/);
});
