import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const cwd = fileURLToPath(new URL('..', import.meta.url));
const missing = spawnSync('qmltestrunner', ['-help']).error;

// Node has things Qt's engine lacks, such as Intl, so only Qt can show that a
// component works there.
test('bits: every demo tab opens and the calendar works under Qt', { skip: missing && 'qmltestrunner is not installed' }, async () => {
	const env = {
		...process.env,
		APP: 'examples/Bits.svelte',
		OUT_DIR: 'dist/bits-tabs',
		QT_QPA_PLATFORM: 'offscreen',
		QT_FORCE_STDERR_LOGGING: '1',
		QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false'
	};
	await run(process.execPath, ['build.mjs'], { cwd, env });
	const { stdout } = await run('qmltestrunner', ['-input', 'test/qml/tst_bits_tabs.qml'], { cwd, env, timeout: 60_000 }).catch((error) => {
		assert.fail(`${error.stdout}\n${error.stderr}`);
	});
	assert.match(stdout, /, 0 failed/);
});
