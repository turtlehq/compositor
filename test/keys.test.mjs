import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const cwd = fileURLToPath(new URL('..', import.meta.url));
const missing = spawnSync('qmltestrunner', ['-help']).error;

// Which item gets a key is up to Qt, so only Qt can test it.
test('keys: real key events under Qt', { skip: missing && 'qmltestrunner is not installed' }, async () => {
	const env = {
		...process.env,
		APP: 'test/qml/KeysApp.svelte',
		OUT_DIR: 'dist/keys',
		QT_QPA_PLATFORM: 'offscreen',
		QT_FORCE_STDERR_LOGGING: '1',
		QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false'
	};
	await run(process.execPath, ['build.mjs'], { cwd, env });
	const { stdout } = await run('qmltestrunner', ['-input', 'test/qml/tst_keys.qml'], { cwd, env, timeout: 60_000 }).catch((error) => {
		assert.fail(`${error.stdout}\n${error.stderr}`);
	});
	assert.match(stdout, /, 0 failed/);
});
