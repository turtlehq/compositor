import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { readFileSync } from 'node:fs';

const run = promisify(execFile);
const cwd = fileURLToPath(new URL('..', import.meta.url));
const missing = spawnSync('qmltestrunner', ['-help']).error;

// In a browser, a duration without a transition- class animates everything.
test('motion: the switch only slides if both classes are motion-safe', () => {
	const source = readFileSync(`${cwd}src/bits/Switch.svelte`, 'utf8');
	assert.match(source, /motion-safe:transition-transform motion-safe:duration-150/);
});

// Sliding, turning back halfway, and what stops when the system asks for less motion.
test('motion: translate animates in Qt, and reduced motion is followed', { skip: missing && 'qmltestrunner is not installed' }, async () => {
	const env = {
		...process.env,
		APP: 'test/qml/MotionApp.svelte',
		OUT_DIR: 'dist/motion',
		QT_QPA_PLATFORM: 'offscreen',
		QT_FORCE_STDERR_LOGGING: '1',
		QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false'
	};
	await run(process.execPath, ['build.mjs'], { cwd, env });
	const { stdout } = await run('qmltestrunner', ['-input', 'test/qml/tst_motion.qml'], { cwd, env, timeout: 60_000 }).catch((error) => {
		assert.fail(`${error.stdout}\n${error.stderr}`);
	});
	assert.match(stdout, /, 0 failed/);
});
