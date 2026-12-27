#!/usr/bin/env bun
/**
 * Run all bun *.smoke.ts files (compositor graph + layout invariants).
 */
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function collect(dir) {
	const out = [];
	for (const name of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, name.name);
		if (name.isDirectory()) {
			out.push(...collect(path));
		} else if (name.name.endsWith('.smoke.ts')) {
			out.push(path);
		}
	}
	return out.sort();
}

const files = [
	...collect(join(root, 'src/lib')),
	...collect(join(root, 'src/routes/compositor'))
];

if (files.length === 0) {
	console.error('[unit-smokes] no *.smoke.ts files found');
	process.exit(1);
}

for (const file of files) {
	const rel = file.replace(`${root}/`, '');
	console.error(`[unit-smokes] ${rel}`);
	const result = spawnSync(process.execPath, [file], { cwd: root, stdio: 'inherit' });
	if (result.status !== 0) {
		process.exit(result.status ?? 1);
	}
}

console.error(`[unit-smokes] ok (${files.length} files)`);
