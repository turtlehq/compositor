import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { runHorizonParitySuite } from './qml/horizon-parity-fixtures.js';
import { bundleHorizonCore, OUT_FILE, resolveHorizonRoot } from '../scripts/sync-horizon-core.mjs';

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

const hRoot = resolveHorizonRoot();
const hExists = existsSync(path.join(hRoot, 'src/lib/core/index.ts'));
const hCoreDirty =
	hExists &&
	(spawnSync('git', ['-C', hRoot, 'status', '--porcelain', '--', 'src/lib/core'], {
		encoding: 'utf8'
	}).stdout || '').trim().length > 0;

test(
	'vendored horizon-core.js matches fresh bundle from horizon-layout',
	{
		skip:
			(!hExists && `horizon-layout not found at ${hRoot}`) ||
			(hCoreDirty && `horizon-layout src/lib/core has uncommitted WIP at ${hRoot}`)
	},
	async () => {
		const expected = (await bundleHorizonCore(hRoot)).code;
		const actual = readFileSync(OUT_FILE, 'utf8');
		assert.equal(actual, expected, 'src/vendor/horizon-core.js is stale — run node scripts/sync-horizon-core.mjs');
	}
);

