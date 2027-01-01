import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const cwd = fileURLToPath(new URL('..', import.meta.url));
const missing = spawnSync('qmltestrunner', ['-help']).error;

test('ui: layer-2 AI primitives mount in Qt', { skip: missing && 'qmltestrunner is not installed' }, async () => {
	const env = {
		...process.env,
		APP: 'test/qml/AiKitApp.svelte',
		OUT_DIR: 'dist/ui-ai',
		QT_QPA_PLATFORM: 'offscreen',
		QT_FORCE_STDERR_LOGGING: '1',
		QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false',
		QML_XHR_ALLOW_FILE_READ: '1',
	};
	await run(process.execPath, ['build.mjs'], { cwd, env });
	const { stdout, stderr } = await run('qmltestrunner', ['-input', 'test/qml/tst_ui_ai.qml'], { cwd, env, timeout: 60_000 }).catch(
		(error) => error,
	);
	assert.match(stdout, /, 0 failed/, stdout + stderr);
	assert.deepEqual(
		(stdout + stderr).split('\n').filter((line) => /svelte-qml:.*(Error|Cannot|Unable)|TypeError|Binding loop/.test(line)),
		[],
	);

	env.APP = 'test/qml/AiKitScrollerApp.svelte';
	env.OUT_DIR = 'dist/ui-ai-scroll';
	await run(process.execPath, ['build.mjs'], { cwd, env });
	const scroll = await run('qmltestrunner', ['-input', 'test/qml/tst_ui_ai_scroll.qml'], { cwd, env, timeout: 60_000 }).catch(
		(error) => error,
	);
	assert.match(scroll.stdout, /, 0 failed/, scroll.stdout + scroll.stderr);
});

test('ui: AI kit module entrypoints exist on disk', () => {
	const root = fileURLToPath(new URL('../src/ui', import.meta.url));
	for (const dir of ['trace', 'code-block', 'message', 'bubble', 'message-scroller']) {
		assert.ok(fs.existsSync(path.join(root, dir, 'index.js')), dir);
	}
});