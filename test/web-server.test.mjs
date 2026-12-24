import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { utimesSync } from 'node:fs';
import http from 'node:http';

const PORT = 4199;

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
	const child = spawn(process.execPath, ['build.mjs', '--web', '--watch', '--serve'], {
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

		const js = await get('/dist/web.mjs');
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
					utimesSync('web.html', now, now);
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
		child.kill('SIGTERM');
		await new Promise((r) => child.once('exit', r));
	}
});
