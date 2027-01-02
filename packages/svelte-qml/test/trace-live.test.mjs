import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { createTraceServer } from '../examples/trace/server.js';

const run = promisify(execFile);
const cwd = fileURLToPath(new URL('..', import.meta.url));
const missing = spawnSync('qmltestrunner', ['-help']).error;

function qtEnv(app, outDir) {
	return {
		...process.env,
		APP: app,
		OUT_DIR: outDir,
		QT_QPA_PLATFORM: 'offscreen',
		QT_FORCE_STDERR_LOGGING: '1',
		QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false',
		QML_XHR_ALLOW_FILE_READ: '1'
	};
}

async function qmlTest(input) {
	const { stdout, stderr } = await run('qmltestrunner', ['-input', input], {
		cwd,
		env: qtEnv('test/qml/TraceLiveApp.svelte', 'dist/trace-live'),
		timeout: 60_000
	}).catch((error) => error);
	assert.match(stdout, /, 0 failed/, stdout + stderr);
	assert.deepEqual(
		(stdout + stderr).split('\n').filter((line) => /svelte-qml:.*(Error|Cannot|Unable)|TypeError|Binding loop/.test(line)),
		[]
	);
}

test('trace demo: live LaneRunEvent stream works under Qt', { skip: missing && 'qmltestrunner is not installed' }, async () => {
	const trace = createTraceServer({ delayScale: 0.4 });
	await trace.listen(4183, '127.0.0.1');
	try {
		await run(process.execPath, ['build.mjs'], { cwd, env: qtEnv('test/qml/TraceLiveApp.svelte', 'dist/trace-live') });
		await qmlTest('test/qml/tst_trace_live.qml');
	} finally {
		await trace.close();
	}
});

test('trace demo: scripted fallback plays in Qt when the server is down', { skip: missing && 'qmltestrunner is not installed' }, async () => {
	await run(process.execPath, ['build.mjs'], {
		cwd,
		env: qtEnv('test/qml/TraceFallbackApp.svelte', 'dist/trace-fallback')
	});
	const { stdout, stderr } = await run('qmltestrunner', ['-input', 'test/qml/tst_trace_fallback.qml'], {
		cwd,
		env: qtEnv('test/qml/TraceFallbackApp.svelte', 'dist/trace-fallback'),
		timeout: 60_000
	}).catch((error) => error);
	assert.match(stdout, /, 0 failed/, stdout + stderr);
	assert.deepEqual(
		(stdout + stderr).split('\n').filter((line) => /svelte-qml:.*(Error|Cannot|Unable)|TypeError|Binding loop/.test(line)),
		[]
	);
});
