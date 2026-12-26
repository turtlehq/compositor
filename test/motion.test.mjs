import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { readFileSync } from 'node:fs';
import * as motion from '../src/bits/mount-motion.js';

const run = promisify(execFile);
const cwd = fileURLToPath(new URL('..', import.meta.url));
const missing = spawnSync('qmltestrunner', ['-help']).error;

// In a browser, a duration without a transition- class animates everything.
test('motion: the switch only slides if both classes are motion-safe', () => {
	const source = readFileSync(`${cwd}src/bits/Switch.svelte`, 'utf8');
	assert.match(source, /motion-safe:transition-transform motion-safe:duration-150/);
});

// Presence removes a part after its EXIT_MS: sooner cuts the fade off, later leaves an
// invisible part in the way.
test('motion: a part is removed when its fade ends, and leaves no slower than it came', () => {
	const last = (classes, prefix) => Number(classes.split(' ').findLast((name) => name.startsWith(`${prefix}duration-`)).split('duration-')[1]);
	for (const [classes, exitMs] of [
		[motion.DIALOG_CONTENT_MOTION, motion.DIALOG_EXIT_MS],
		[motion.DIALOG_OVERLAY_MOTION, motion.DIALOG_EXIT_MS],
		[motion.POPOVER_CONTENT_MOTION, motion.POPOVER_EXIT_MS]
	]) {
		assert.equal(last(classes, 'data-[ending-style]:'), exitMs);
		assert.ok(last(classes, '') > exitMs);
	}
	assert.equal(last(motion.TOAST_MOTION, ''), motion.TOAST_EXIT_MS);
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
