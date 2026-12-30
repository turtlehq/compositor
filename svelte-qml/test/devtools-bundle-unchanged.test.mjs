import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const project = fileURLToPath(new URL('..', import.meta.url));

test('bundle unchanged: consecutive app builds match', async () => {
	const hash = async () => {
		const data = await readFile(`${project}/dist/app.mjs`);
		return createHash('sha256').update(data).digest('hex');
	};
	await execFileAsync('node', ['build.mjs'], { cwd: project });
	const a = await hash();
	await execFileAsync('node', ['build.mjs'], { cwd: project });
	const b = await hash();
	assert.equal(a, b);
});