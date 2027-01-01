import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawn, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { buildColors, COLOR_NAMES, contrast, parseOmarchy, selectionColor } from '../src/theme/colors.js';
import { getSystemTheme, getTheme, onThemeChange, setSystemTheme, setTheme } from '../src/theme/theme.js';

const run = promisify(execFile);
const cwd = fileURLToPath(new URL('..', import.meta.url));
// Copies of Omarchy color files, so that the tests need nothing outside this folder.
const themes = fileURLToPath(new URL('./fixtures/themes/', import.meta.url));
const missing = spawnSync('qmltestrunner', ['-help']).error;

function checkReadable(colors, what) {
	for (const name of COLOR_NAMES) {
		assert.match(colors[name], /^#[0-9a-f]{6}$/, `${what}: ${name}`);
		if (!name.endsWith('foreground')) continue;
		const surface = name === 'foreground' ? 'background' : name.slice(0, -'-foreground'.length);
		const ratio = contrast(colors[name], colors[surface]);
		assert.ok(ratio >= 4.5, `${what}: ${name} on ${surface} is ${ratio.toFixed(2)}`);
	}
}

test('theme: web and QML expose the same platform runtime contract', async () => {
	const [qml, web] = await Promise.all([import('../src/platform.js'), import('../src/platform-web.js')]);
	assert.deepEqual(Object.keys(web).sort(), Object.keys(qml).sort());
});

test('theme: text can be read on every accent', () => {
	for (const scheme of ['light', 'dark']) {
		checkReadable(buildColors(scheme), scheme);
		for (let r = 0; r < 256; r += 51) for (let g = 0; g < 256; g += 51) for (let b = 0; b < 256; b += 51) {
			const accent = `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
			checkReadable(buildColors(scheme, { accent }), `${scheme} ${accent}`);
			checkReadable(buildColors(scheme, {}, { primary: accent, card: accent, background: accent }), `${scheme} own ${accent}`);
		}
	}
});

test('theme: every Omarchy theme in the fixtures is read, and its text can be read', () => {
	const names = readdirSync(themes);
	assert.ok(names.length >= 9);
	for (const name of names) {
		const found = parseOmarchy(readFileSync(`${themes}${name}/colors.toml`, 'utf8'));
		assert.equal(found.scheme, 'dark', name);
		const colors = buildColors(found.scheme, found.base);
		checkReadable(colors, name);
		assert.equal(colors.background, found.base.background, name);
		assert.equal(colors.primary, found.base.accent, name);
	}
	assert.equal(parseOmarchy('background = "#ffffff"\nforeground = "#111111" # ink').scheme, 'light');
	assert.equal(parseOmarchy(''), null);
	assert.equal(parseOmarchy('accent = "#ffffff"'), null);
});

test('theme: system background is exposed and notifies when it changes', () => {
	const seen = [];
	const stop = onThemeChange(() => seen.push(getTheme()));
	setSystemTheme({ scheme: 'dark', background: 'file:///tmp/a.png' });
	assert.equal(getSystemTheme().background, 'file:///tmp/a.png');
	const afterFirst = seen.length;
	setSystemTheme({ scheme: 'dark', background: 'file:///tmp/a.png' });
	assert.equal(seen.length, afterFirst, 'same background is no change');
	setSystemTheme({ scheme: 'dark', background: 'file:///tmp/b.png' });
	assert.equal(getSystemTheme().background, 'file:///tmp/b.png');
	assert.equal(seen.length, afterFirst + 1, 'a new background notifies listeners');
	stop();
	setSystemTheme({});
});

test('theme: selected text is never highlighted in black, white or grey', () => {
	const highlight = (colors) => selectionColor(colors.primary, colors.blue);
	assert.equal(highlight(buildColors('light')), '#0066cc');
	assert.equal(highlight(buildColors('dark')), '#80aee7');
	assert.equal(highlight(buildColors('light', { accent: '#007aff' })), '#007aff', 'a real accent stays');
	assert.equal(selectionColor('#e5e5e5', '#888888'), '#3b82f6');
	for (const name of readdirSync(themes)) {
		const found = parseOmarchy(readFileSync(`${themes}${name}/colors.toml`, 'utf8'));
		const c = highlight(buildColors(found.scheme, found.base));
		const rgb = [1, 3, 5].map((at) => parseInt(c.slice(at, at + 2), 16));
		assert.ok(Math.max(...rgb) - Math.min(...rgb) >= 32, `${name}: ${c}`);
	}
});

test('theme: the app has the last word, and mistakes are named', () => {
	let changes = 0;
	const stop = onThemeChange(() => changes++);
	setSystemTheme({ scheme: 'light', accent: '#0a60ff' });
	assert.equal(getTheme().colors.primary, '#0a60ff');
	setSystemTheme({ scheme: 'light', accent: '#0a60ff' });
	assert.equal(changes, 1, 'the same theme again is no change');
	setTheme({ colors: { primary: '#abc', dark: { primary: '#123456' } } });
	assert.equal(getTheme().colors.primary, '#aabbcc');
	setTheme({ scheme: 'dark' });
	assert.equal(getTheme().colors.primary, '#123456');
	assert.throws(() => setTheme({ colors: { brand: '#fff' } }), /no color called 'brand'/);
	assert.throws(() => setTheme({ colors: { primary: 'tomato' } }), /must look like/);
	assert.throws(() => setTheme({ scheme: 'auto' }), /scheme must be/);
	assert.equal(getTheme().colors.primary, '#123456', 'a mistake changes nothing');
	stop();
	setTheme({ scheme: 'system', colors: {} });
	setSystemTheme({});
	assert.equal(getTheme().scheme, 'dark');
});

test('theme: Qt follows the system and Omarchy', { skip: missing && 'qmltestrunner is not installed' }, async () => {
	const env = {
		...process.env,
		APP: 'test/qml/ThemeApp.svelte',
		OUT_DIR: 'dist/theme',
		QT_QPA_PLATFORM: 'offscreen',
		QT_FORCE_STDERR_LOGGING: '1',
		QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false'
	};
	await run(process.execPath, ['build.mjs'], { cwd, env });

	const dir = `${cwd}dist/theme/omarchy`;
	rmSync(dir, { recursive: true, force: true });
	mkdirSync(dir, { recursive: true });
	const file = {};
	for (const name of ['claude', 'vercel']) {
		cpSync(`${themes}${name}/colors.toml`, `${dir}/${name}/colors.toml`);
		utimesSync(`${dir}/${name}/colors.toml`, 1e9, 1e9);
		file[name] = readFileSync(`${dir}/${name}/colors.toml`, 'utf8');
	}
	assert.equal(file.claude.length, file.vercel.length);
	symlinkSync('claude', `${dir}/theme`);

	let output = '';
	const child = spawn('qmltestrunner', ['-input', 'test/qml/tst_theme.qml'], { cwd, env, timeout: 60_000 });
	const read = (chunk) => {
		const before = output.includes('SWITCH');
		output += chunk;
		if (before || !output.includes('SWITCH')) return;
		symlinkSync('vercel', `${dir}/next`);
		renameSync(`${dir}/next`, `${dir}/theme`);
	};
	child.stdout.on('data', read);
	child.stderr.on('data', read);
	const code = await new Promise((done) => child.on('close', done));
	assert.equal(code, 0, output);
	assert.match(output, /, 0 failed/);
	assert.deepEqual(output.split('\n').filter((line) => /svelte-qml:|TypeError|Binding loop|does not exist/.test(line)), []);
	for (const name of Object.keys(file)) assert.equal(readFileSync(`${dir}/${name}/colors.toml`, 'utf8'), file[name], 'the theme file is untouched');
});
