import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, mkdtempSync, realpathSync, rmSync, symlinkSync, utimesSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('..', import.meta.url));

// The server runs in its own folder and on a free port: the project's dist/ and
// web.html are what an open preview reloads from, and two test runs can overlap.
function serverFolder() {
	const dir = realpathSync(mkdtempSync(join(tmpdir(), 'svelte-qml-web-')));
	for (const name of ['src', 'examples', 'node_modules', 'package.json']) symlinkSync(join(project, name), join(dir, name));
	copyFileSync(join(project, 'web.html'), join(dir, 'web.html'));
	return dir;
}

function freePort() {
	return new Promise((resolve, reject) => {
		const probe = http.createServer().once('error', reject);
		probe.listen(0, '127.0.0.1', () => {
			const { port } = probe.address();
			probe.close(() => resolve(port));
		});
	});
}

const PORT = await freePort();

// The server answers before the first build has finished.
async function getBuilt(path) {
	const deadline = Date.now() + 5000;
	for (;;) {
		const res = await get(path);
		if (res.status !== 404 || Date.now() > deadline) return res;
		await new Promise((r) => setTimeout(r, 50));
	}
}

function get(path) {
	return new Promise((resolve, reject) => {
		const req = http.get(`http://127.0.0.1:${PORT}${path}`, (res) => {
			let body = '';
			res.setEncoding('utf8');
			res.on('data', (chunk) => { body += chunk; });
			res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
		});
		req.on('error', reject);
	});
}

test('web dev server: serves web.html & web.mjs with no-store and pushes SSE reload', async () => {
	const dir = serverFolder();
	const child = spawn(process.execPath, [join(project, 'build.mjs'), '--web', '--watch', '--serve'], {
		cwd: dir,
		env: { ...process.env, PORT: String(PORT) },
		stdio: ['ignore', 'pipe', 'pipe']
	});

	try {
		await new Promise((resolve, reject) => {
			const timer = setTimeout(() => reject(new Error('server start timeout')), 5000);
			let out = '';
			child.stdout.setEncoding('utf8');
			child.stdout.on('data', (d) => {
				out += d;
				if (out.includes('live reload enabled')) {
					clearTimeout(timer);
					resolve();
				}
			});
			child.on('exit', (code) => {
				clearTimeout(timer);
				reject(new Error(`server exited early with code ${code}`));
			});
		});

		const html = await get('/web.html');
		assert.equal(html.status, 200);
		assert.equal(html.headers['cache-control'], 'no-store');
		assert.match(html.body, /EventSource\('\/__reload'\)/);
		assert.doesNotMatch(html.body, /border:\s*none/);

		const js = await getBuilt('/dist/web.mjs');
		assert.equal(js.status, 200);
		assert.match(js.headers['content-type'], /javascript/);
		assert.equal(js.headers['cache-control'], 'no-store');
		assert.ok(js.body.length > 1000);

		const miss = await get('/does-not-exist.txt');
		assert.equal(miss.status, 404);

		// Verify SSE /__reload fires when web.html is touched
		await new Promise((resolve, reject) => {
			const timer = setTimeout(() => reject(new Error('SSE reload timeout')), 4000);
			const req = http.get(`http://127.0.0.1:${PORT}/__reload`, (res) => {
				assert.equal(res.statusCode, 200);
				assert.match(res.headers['content-type'], /text\/event-stream/);
				res.setEncoding('utf8');
				let buf = '';
				res.on('data', (chunk) => {
					buf += chunk;
					if (buf.includes('data: reload')) {
						clearTimeout(timer);
						req.destroy();
						resolve();
					}
				});
				setTimeout(() => {
					const now = new Date();
					utimesSync(join(dir, 'web.html'), now, now);
				}, 100);
			});
			req.on('error', (err) => {
				if (err.code !== 'ECONNRESET') {
					clearTimeout(timer);
					reject(err);
				}
			});
		});
	} finally {
		// A server that already exited sends no second 'exit' to wait for.
		if (child.exitCode === null && child.signalCode === null) {
			const exited = new Promise((r) => child.once('exit', r));
			child.kill('SIGTERM');
			await exited;
		}
		rmSync(dir, { recursive: true, force: true });
	}
});
