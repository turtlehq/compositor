import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { parseSafeClass, toWebClasses } from '../src/safe-area.js';

const run = promisify(execFile);
const cwd = fileURLToPath(new URL('..', import.meta.url));
const missing = spawnSync('qmltestrunner', ['-help']).error;

test('safe area: only the documented classes count', () => {
	for (const yes of ['p-safe', 'px-safe', 'mb-safe-or-4', '-mt-safe', 'inset-safe', 'inset-x-safe-offset-2', 'top-safe', '-left-safe-offset-[3px]']) assert.ok(parseSafeClass(yes), yes);
	for (const no of ['p-4', 'safe', 'pt-safer', 'pt-safe-4', 'pt-safe-or-', 'pt-safe-or-x', '-p-safe', 'h-safe', 'xp-safe', 'inset-t-safe']) assert.equal(parseSafeClass(no), null, no);
});

test('safe area: browsers get the same space from CSS', () => {
	assert.equal(toWebClasses('flex p-4'), 'flex p-4');
	assert.equal(toWebClasses('flex pt-safe md:pb-safe-or-4 gap-2'), 'flex pt-[env(safe-area-inset-top)] md:pb-[max(env(safe-area-inset-bottom),16px)] gap-2');
	assert.equal(toWebClasses('px-safe-offset-2'), 'pl-[calc(env(safe-area-inset-left)_+_8px)] pr-[calc(env(safe-area-inset-right)_+_8px)]');
	assert.equal(toWebClasses('-mt-safe bottom-safe'), 'mt-[calc(env(safe-area-inset-top)_*_-1)] bottom-[env(safe-area-inset-bottom)]');
});

test('safe area: Qt leaves the room and follows changes', { skip: missing && 'qmltestrunner is not installed' }, async () => {
	const env = {
		...process.env,
		APP: 'test/qml/SafeAreaApp.svelte',
		OUT_DIR: 'dist/safe-area',
		QT_QPA_PLATFORM: 'offscreen',
		QT_FORCE_STDERR_LOGGING: '1',
		QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false'
	};
	await run(process.execPath, ['build.mjs'], { cwd, env });
	const { stdout, stderr } = await run('qmltestrunner', ['-input', 'test/qml/tst_safe_area.qml'], { cwd, env, timeout: 60_000 }).catch((error) => {
		assert.fail(`${error.stdout}\n${error.stderr}`);
	});
	assert.match(stdout, /, 0 failed/);
	assert.doesNotMatch(stdout + stderr, /svelte-qml:|TypeError|Binding loop/);
});
