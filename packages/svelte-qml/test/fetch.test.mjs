import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { differences } from './fetch-cases.js';
import { startServer } from './fetch-server.mjs';
import { resolveUrl, setBaseUrl } from '../src/net/url.js';

const run = promisify(execFile);
const cwd = fileURLToPath(new URL('..', import.meta.url));
const missing = spawnSync('qmltestrunner', ['-help']).error;

test('fetch: the cases describe what Node does', async (t) => {
	const server = await startServer();
	t.after(server.stop);
	assert.deepEqual(await differences(server.base), []);
});

test('fetch: relative URLs resolve as in a browser', () => {
	assert.throws(() => resolveUrl('/api'), /setBaseUrl/);
	assert.throws(() => setBaseUrl('file:///x'), TypeError);
	for (const base of ['https://a.b/c/d?x=1', 'https://a.b', 'http://h:81/c/']) {
		setBaseUrl(base);
		for (const url of ['/api/x', 'y', '../z', '?q=2', '', '#f', '//o.p/q', './', '..', 'a/./b/../c?d=../e', 'http://z.y/k#h', '../../../w']) {
			const expected = new URL(url, base);
			expected.hash = '';
			assert.equal(resolveUrl(url), expected.href, `${url} on ${base}`);
		}
	}
	setBaseUrl(null);
});

test('fetch: Qt does the same, and ignores what is no longer needed', { skip: missing && 'qmltestrunner is not installed' }, async (t) => {
	const server = await startServer();
	t.after(server.stop);
	const env = {
		...process.env,
		APP: 'test/qml/FetchApp.svelte',
		OUT_DIR: 'dist/fetch',
		QT_QPA_PLATFORM: 'offscreen',
		QT_FORCE_STDERR_LOGGING: '1',
		QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false'
	};
	mkdirSync(`${cwd}/dist/fetch`, { recursive: true });
	writeFileSync(`${cwd}/dist/fetch/base.js`, `export const base = '${server.base}';\n`);
	await run(process.execPath, ['build.mjs'], { cwd, env });
	const { stdout, stderr } = await run('qmltestrunner', ['-input', 'test/qml/tst_fetch.qml'], { cwd, env, timeout: 60_000 }).catch((error) => {
		assert.fail(`${error.stdout}\n${error.stderr}`);
	});
	assert.match(stdout, /, 0 failed/);
	assert.doesNotMatch(stdout + stderr, /svelte-qml:/, 'no error was logged');
	assert.ok(!server.requested.includes('/echo?never'), 'an aborted signal sends nothing');
});
