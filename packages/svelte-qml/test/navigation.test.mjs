import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const cwd = fileURLToPath(new URL('..', import.meta.url));
const missing = spawnSync('qmltestrunner', ['-help']).error;

// The browser's half is e2e/navigation.spec.ts.
test('bits: Navigation menu and Link preview work by mouse and keyboard in Qt', { skip: missing && 'qmltestrunner is not installed' }, async () => {
	const env = {
		...process.env,
		APP: 'test/qml/NavigationApp.svelte',
		OUT_DIR: 'dist/navigation',
		QT_QPA_PLATFORM: 'offscreen',
		QT_FORCE_STDERR_LOGGING: '1',
		QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false',
		QML_XHR_ALLOW_FILE_READ: '1'
	};
	await run(process.execPath, ['build.mjs'], { cwd, env });
	const { stdout, stderr } = await run('qmltestrunner', ['-input', 'test/qml/tst_navigation.qml'], { cwd, env, timeout: 60_000 }).catch((error) => error);
	assert.match(stdout, /, 0 failed/, stdout + stderr);
	assert.deepEqual((stdout + stderr).split('\n').filter((line) => /svelte-qml:.*(Error|Cannot|Unable)|TypeError|Binding loop/.test(line)), []);
});
