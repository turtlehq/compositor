import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { cn } from '../src/ui/cn.js';
import { buttonVariants } from '../src/ui/button-variants.js';

const run = promisify(execFile);
const cwd = fileURLToPath(new URL('..', import.meta.url));
const missing = spawnSync('qmltestrunner', ['-help']).error;

test('ui: a class given to a component wins over its own', () => {
	assert.equal(cn('h-9 px-4 bg-primary', ['h-8', { 'bg-card': true, hidden: false }], null), 'px-4 h-8 bg-card');
	assert.equal(cn('p-2 text-sm text-foreground', 'text-xs pt-safe'), 'p-2 text-foreground text-xs pt-safe');
	const classes = buttonVariants({ variant: 'ghost', size: 'icon', class: 'size-7' }).split(' ');
	assert.ok(classes.includes('size-7') && !classes.includes('size-9') && classes.includes('hover:bg-accent'));
});

test('sidebar: chats, search, folding, icons only, sliding away, small screens', { skip: missing && 'qmltestrunner is not installed' }, async () => {
	const env = {
		...process.env,
		APP: 'test/qml/SidebarApp.svelte',
		OUT_DIR: 'dist/sidebar-test',
		QT_QPA_PLATFORM: 'offscreen',
		QT_FORCE_STDERR_LOGGING: '1',
		QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false',
		QML_XHR_ALLOW_FILE_READ: '1'
	};
	await run(process.execPath, ['build.mjs'], { cwd, env });
	const { stdout, stderr } = await run('qmltestrunner', ['-input', 'test/qml/tst_sidebar.qml'], { cwd, env, timeout: 60_000 }).catch((error) => error);
	assert.match(stdout, /, 0 failed/, stdout + stderr);
	assert.deepEqual((stdout + stderr).split('\n').filter((line) => /svelte-qml:.*(Error|Cannot|Unable)|TypeError|Binding loop/.test(line)), []);
});
