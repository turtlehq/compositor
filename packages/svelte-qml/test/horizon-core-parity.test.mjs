import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { runHorizonParitySuite } from './qml/horizon-parity-fixtures.js';

const run = promisify(execFile);
const cwd = fileURLToPath(new URL('..', import.meta.url));
const missingQml = spawnSync('qmltestrunner', ['-help']).error;

test('horizon-core parity: Node vs Qt JSON matches identically', { skip: missingQml && 'qmltestrunner is not installed' }, async () => {
	const nodeJson = runHorizonParitySuite();
	assert.ok(nodeJson.length > 1000, 'expected non-trivial parity JSON');

	const env = {
		...process.env,
		APP: 'test/qml/HorizonParityApp.svelte',
		OUT_DIR: 'dist/horizon-parity',
		QT_QPA_PLATFORM: 'offscreen',
		QT_FORCE_STDERR_LOGGING: '1',
		QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false'
	};
	await run(process.execPath, ['build.mjs'], { cwd, env });
	const { stdout, stderr } = await run(
		'qmltestrunner',
		['-input', 'test/qml/tst_horizon_parity.qml'],
		{ cwd, env, timeout: 60_000, maxBuffer: 16 * 1024 * 1024 }
	).catch((error) => {
		assert.fail(`${error.stdout}\n${error.stderr}`);
	});

	assert.match(stdout, /, 0 failed/);
	const combined = `${stdout}\n${stderr}`;
	const start = combined.indexOf('PARITY_JSON_START');
	const end = combined.indexOf('PARITY_JSON_END');
	assert.ok(start >= 0 && end > start, `missing PARITY_JSON markers in output:\n${combined.slice(0, 1200)}`);
	const qtJson = combined.slice(start + 'PARITY_JSON_START'.length, end);
	assert.equal(qtJson, nodeJson, 'Qt horizon-core output diverged from Node output');
});

