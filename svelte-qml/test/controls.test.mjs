import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const cwd = fileURLToPath(new URL('..', import.meta.url));
const missing = spawnSync('qmltestrunner', ['-help']).error;

// The browser's half is e2e/controls.spec.ts.
test('bits: the small components work by mouse and keyboard in Qt', { skip: missing && 'qmltestrunner is not installed' }, async () => {
	const env = {
		...process.env,
		APP: 'test/qml/ControlsApp.svelte',
		OUT_DIR: 'dist/controls',
		QT_QPA_PLATFORM: 'offscreen',
		QT_FORCE_STDERR_LOGGING: '1',
		QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false',
		QML_XHR_ALLOW_FILE_READ: '1'
	};
	await run(process.execPath, ['build.mjs'], { cwd, env });
	const { stdout, stderr } = await run('qmltestrunner', ['-input', 'test/qml/tst_controls.qml'], { cwd, env, timeout: 60_000 }).catch((error) => error);
	assert.match(stdout, /, 0 failed/, stdout + stderr);
	// One picture is broken on purpose.
	assert.deepEqual((stdout + stderr).split('\n').filter((line) => /svelte-qml:.*(Error|Cannot|Unable)|TypeError|Binding loop/.test(line) && !/base64,AAAA/.test(line)), []);
});
