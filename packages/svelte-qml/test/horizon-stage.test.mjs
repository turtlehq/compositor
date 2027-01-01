import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
const run = promisify(execFile);
const cwd = fileURLToPath(new URL('..', import.meta.url));
const missing = spawnSync('qmltestrunner', ['-help']).error;
const skipFullStage =
	!process.env.SVELTE_QML_FULL_STAGE &&
	'full compositor stage QML suite is opt-in (`SVELTE_QML_FULL_STAGE=1` or `just horizon-check --stage`); default `pnpm check` stays wedge-fast (see docs/plans/agent-ergonomics-and-latency.md)';

test('horizon Qt stage: input & mounts survive split/move/close and drag clamps', { skip: (missing && 'qmltestrunner is not installed') || skipFullStage }, async () => {
	const env = {
		...process.env,
		APP: '../../apps/compositor/src/App.svelte',
		OUT_DIR: 'dist/horizon-stage-test',
		HORIZON_TEST_PROBES: '1',
		QT_QPA_PLATFORM: 'offscreen',
		QT_FORCE_STDERR_LOGGING: '1',
		QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false'
	};
	await run(process.execPath, ['build.mjs'], { cwd, env });
	const { stdout } = await run(
		'qmltestrunner',
		['-input', 'test/qml/tst_horizon_stage.qml'],
		{ cwd, env, timeout: 120_000 }
	).catch((error) => {
		assert.fail(`${error.stdout}\n${error.stderr}`);
	});
	assert.match(stdout, /, 0 failed/);
});

