import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { globSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { assertBitsColorsStdout } from './qml-baseline.js';

const run = promisify(execFile);
const cwd = fileURLToPath(new URL('..', import.meta.url));
// The real src/: the smoke runs these tests in a copy that only links to it.
const src = realpathSync(fileURLToPath(new URL('../src', import.meta.url)));
const missing = spawnSync('qmltestrunner', ['-help']).error;

test('bits: colors have names, so that they follow the system', () => {
	const files = globSync('**/*.{svelte,js,ts}', { cwd: join(src, 'bits') });
	assert.ok(files.length > 50);
	for (const file of files) {
		// The dialog darkens the page behind it in either scheme.
		const text = readFileSync(join(src, 'bits', file), 'utf8').replace('bg-black/60', '');
		const fixed = text.match(/\b(bg|text|border|ring|outline|placeholder|fill|stroke|from|via|to)-([a-z]+-\d{2,3}\b|white|black|\[#)/g) ?? [];
		assert.deepEqual(fixed, [], file);
	}
});

test('bits: text can be read in light, dark and every Omarchy theme', { skip: missing && 'qmltestrunner is not installed' }, async () => {
	const env = {
		...process.env,
		APP: 'test/qml/BitsColorsApp.svelte',
		OUT_DIR: 'dist/bits-colors',
		QT_QPA_PLATFORM: 'offscreen',
		QT_FORCE_STDERR_LOGGING: '1',
		QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false',
		QML_XHR_ALLOW_FILE_READ: '1'
	};
	await run(process.execPath, ['build.mjs'], { cwd, env });
	const folder = fileURLToPath(new URL('./fixtures/themes', import.meta.url));
	const themes = Object.fromEntries(globSync('*/colors.toml', { cwd: folder }).map((file) => [dirname(file), `file://${join(folder, file)}`]));
	const names = Object.keys(themes);
	assert.ok(names.length >= 9);
	writeFileSync(join(cwd, 'dist/bits-colors/themes.json'), JSON.stringify(themes));
	const { stdout, stderr } = await run('qmltestrunner', ['-input', 'test/qml/tst_bits_colors.qml'], {
		cwd,
		timeout: 60_000,
		env
	}).catch((error) => error);
	assertBitsColorsStdout(stdout + stderr);
	for (const name of ['light', 'dark', ...names]) assert.ok(stdout.includes(`test_readable(${name})`), `${name} was not tried`);
	assert.deepEqual((stdout + stderr).split('\n').filter((line) => /svelte-qml:.*(Error|Cannot|Unable)|TypeError|Binding loop/.test(line)), []);
});
