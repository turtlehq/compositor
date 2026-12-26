import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { selectable } from '../src/selection.js';

const run = promisify(execFile);
const cwd = fileURLToPath(new URL('..', import.meta.url));
const missing = spawnSync('qmltestrunner', ['-help']).error;

test('selection: the nearest select- class wins, and buttons never select', () => {
	const inside = (select, parent, name = 'box') => ({ name, parent, layout: select ? { select } : {} });
	const page = inside('text', null);
	assert.equal(selectable(inside(null, null)), null);
	assert.equal(selectable(inside(null, page)), page);
	assert.equal(selectable(inside('none', page)), null);
	assert.equal(selectable(inside('auto', page)), page);
	const all = inside('all', inside('none', page));
	assert.equal(selectable(inside(null, all)), all);
	assert.equal(selectable(inside('text', inside(null, page, 'button'))), null);
});

test('selection: mouse, copy shortcut and touch in Qt', { skip: missing && 'qmltestrunner is not installed' }, async () => {
	const env = {
		...process.env,
		APP: 'test/qml/SelectionApp.svelte',
		OUT_DIR: 'dist/selection',
		QT_QPA_PLATFORM: 'offscreen',
		QT_FORCE_STDERR_LOGGING: '1',
		QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false'
	};
	await run(process.execPath, ['build.mjs'], { cwd, env });
	// One after the other: both use the clipboard.
	for (const file of ['tst_selection.qml', 'tst_selection_touch.qml']) {
		const { stdout, stderr } = await run('qmltestrunner', ['-input', `test/qml/${file}`], { cwd, env, timeout: 60_000 }).catch((error) => {
			assert.fail(`${error.stdout}\n${error.stderr}`);
		});
		assert.match(stdout, /, 0 failed/);
		assert.doesNotMatch(stdout + stderr, /svelte-qml:|TypeError|Binding loop/);
	}
});
