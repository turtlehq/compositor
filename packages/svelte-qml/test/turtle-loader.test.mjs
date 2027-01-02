import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import {
	mixHex,
	TURTLE_TILES,
	turtleFills,
	turtleStaticFills,
} from '../src/ui/turtle-loader.js';
import { buildColors } from '../src/theme/colors.js';

const run = promisify(execFile);
const cwd = fileURLToPath(new URL('..', import.meta.url));
const missing = spawnSync('qmltestrunner', ['-help']).error;

test('turtle loader: the mark is seven tiles in pulse order', () => {
	assert.equal(TURTLE_TILES.length, 7);
	const names = TURTLE_TILES.map((tile) => tile.name);
	assert.deepEqual(names, ['shell', 'head', 'front-right', 'back-right', 'tail', 'back-left', 'front-left']);
	TURTLE_TILES.forEach((tile, i) => {
		assert.ok(tile.d.startsWith('M'), `${tile.name} has a path`);
		assert.ok(tile.d.endsWith('Z'), `${tile.name} closes its path`);
		assert.ok(Math.abs(tile.phase - i / 7) < 1e-9, `${tile.name} phase ${tile.phase}`);
	});
});

test('turtle loader: one frame blends from muted foreground to primary', () => {
	const colors = buildColors('dark', {}, { primary: '#ff0000' });
	const fills = turtleFills(0, colors);
	assert.equal(fills.length, 7);
	assert.equal(fills[0], '#ff0000', 'shell peaks at phase 0');
	assert.equal(fills[4], colors['muted-foreground'], 'the tail is at rest at phase 0');
	for (const fill of fills) assert.match(fill, /^#[0-9a-f]{6}$/);

	const half = turtleFills(0, { 'muted-foreground': '#000000', primary: '#ffffff' })[0];
	assert.equal(half, '#ffffff');
	assert.equal(mixHex('#000000', '#ffffff', 0.5), '#808080');
	assert.equal(mixHex('#123456', '#abcdef', 0), '#123456');
	assert.equal(mixHex('#123456', '#abcdef', 1), '#abcdef');
	assert.equal(mixHex('not-a-color', '#ffffff', 0.5), 'not-a-color');
	assert.equal(turtleFills(1, colors)[0], fills[0], 'phase wraps');
});

test('turtle loader: reduced motion rests every tile in the base color', () => {
	const colors = buildColors('light');
	assert.deepEqual(turtleStaticFills(colors), Array(7).fill(colors['muted-foreground']));
});

// The browser's half is e2e/turtle-loader.spec.ts.
test(
	'turtle loader: the mark animates, follows the theme and stops for reduced motion in Qt',
	{ skip: missing && 'qmltestrunner is not installed' },
	async () => {
		const env = {
			...process.env,
			APP: 'test/qml/TurtleLoaderApp.svelte',
			OUT_DIR: 'dist/turtle-loader',
			QT_QPA_PLATFORM: 'offscreen',
			QT_FORCE_STDERR_LOGGING: '1',
			QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false',
			QML_XHR_ALLOW_FILE_READ: '1',
		};
		await run(process.execPath, ['build.mjs'], { cwd, env });
		const { stdout, stderr } = await run('qmltestrunner', ['-input', 'test/qml/tst_turtle_loader.qml'], {
			cwd,
			env,
			timeout: 60_000,
		}).catch((error) => error);
		assert.match(stdout, /, 0 failed/, stdout + stderr);
		assert.deepEqual(
			(stdout + stderr)
				.split('\n')
				.filter((line) => /svelte-qml:.*(Error|Cannot|Unable)|TypeError|Binding loop/.test(line)),
			[],
		);
	},
);
