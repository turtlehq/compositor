#!/usr/bin/env node
/**
 * One-command live Qt + web inspector for Horizon Stage.
 *
 * Replaces ad-hoc lsof/ps/curl/PIL probing with compact JSON outputs.
 * Run `node scripts/horizon-inspect.mjs --help` for subcommands.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { call, hubPort } from '../devtools/hub.mjs';

const SVELTE_QML_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO_ROOT = resolve(SVELTE_QML_ROOT, '../..');

const MIME = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.mjs': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.jpeg': 'image/jpeg',
	'.ico': 'image/x-icon'
};

function usage() {
	console.log(`Usage: horizon-inspect.mjs <command> [options]

Commands:
  status                               Check devtools hub (:4320), web preview (:4175), and bundle timestamps
  tree [--id ID] [--match S] [--depth N] [--limit N]
                                       Print live Qt element tree
  inspect <id>                         Inspect one live Qt element as JSON
  shot [--out PATH] [--id ID]          Save live Qt window/element screenshot (default: ../rug/horizon-qt.png)
  click <id>                           Click a live Qt element
  type [--id ID] [--text S] [--key K]  Type/press keys in the live Qt window
  sheet [path]                         Read live Horizon formula sheet
  set-formula <path> <expr>            Apply one live formula override
  reset-formulas [path]                Reset one or all live formula overrides
  web-probe [--names a,b,c] [--scheme dark|light] [--shot PATH] [--url URL]
                                       Probe computed styles/rects in headless Chromium (and optional PNG)`);
}

function parseFlags(argv) {
	const positional = [];
	const flags = {};
	for (let i = 0; i < argv.length; i++) {
		const tok = argv[i];
		if (tok.startsWith('--')) {
			const eq = tok.indexOf('=');
			if (eq >= 0) {
				flags[tok.slice(2, eq)] = tok.slice(eq + 1);
			} else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
				flags[tok.slice(2)] = argv[++i];
			} else {
				flags[tok.slice(2)] = true;
			}
		} else {
			positional.push(tok);
		}
	}
	return { positional, flags };
}

async function reachable(url, timeoutMs = 800) {
	const ctrl = new AbortController();
	const timer = setTimeout(() => ctrl.abort(), timeoutMs);
	try {
		const res = await fetch(url, { signal: ctrl.signal });
		return { ok: res.status < 500, status: res.status };
	} catch {
		return { ok: false, status: null };
	} finally {
		clearTimeout(timer);
	}
}

function fileInfo(p) {
	if (!existsSync(p)) return { exists: false };
	const st = statSync(p);
	return { exists: true, size_kb: Number((st.size / 1024).toFixed(1)), mtime: st.mtime.toISOString() };
}

function startStaticServer() {
	return new Promise((resolveServer, reject) => {
		const server = createServer((req, res) => {
			const urlPath = (req.url || '/').split('?')[0];
			const rel = urlPath === '/' ? 'apps/compositor/web.html' : urlPath.replace(/^\/+/, '');
			let full = resolve(SVELTE_QML_ROOT, rel);
			if (!full.startsWith(SVELTE_QML_ROOT) || !existsSync(full)) {
				full = resolve(REPO_ROOT, rel);
				if (!full.startsWith(REPO_ROOT) || !existsSync(full)) {
					res.writeHead(404);
					res.end('Not found');
					return;
				}
			}
			res.writeHead(200, {
				'Content-Type': MIME[extname(full)] || 'application/octet-stream',
				'Cache-Control': 'no-store'
			});
			res.end(readFileSync(full));
		});
		server.once('error', reject);
		server.listen(0, '127.0.0.1', () => {
			const addr = server.address();
			resolveServer({ server, url: `http://127.0.0.1:${addr.port}/apps/compositor/web.html` });
		});
	});
}

async function cmdStatus() {
	const dPort = hubPort();
	const wPort = Number(process.env.PORT) || 4175;
	const [hub, web] = await Promise.all([
		reachable(`http://127.0.0.1:${dPort}/`),
		reachable(`http://127.0.0.1:${wPort}/apps/compositor/web.html`)
	]);
	const revPath = join(SVELTE_QML_ROOT, 'dist', 'horizon-devtools', 'rev.txt');
	const rev = existsSync(revPath) ? readFileSync(revPath, 'utf8').trim() : null;
	console.log(
		JSON.stringify(
			{
				devtools_hub: { port: dPort, reachable: hub.ok, http_status: hub.status },
				web_preview: { port: wPort, reachable: web.ok, http_status: web.status },
				devtools_rev: rev,
				bundles: {
					qt_devtools: fileInfo(join(SVELTE_QML_ROOT, 'dist', 'horizon-devtools', 'app.mjs')),
					web: fileInfo(join(SVELTE_QML_ROOT, 'dist', 'horizon', 'web.mjs'))
				}
			},
			null,
			2
		)
	);
}

async function cmdWebProbe(flags) {
	const names = String(flags.names || 'horizon-root,pane-p-main,tab-label-v-main')
		.split(',')
		.map((s) => s.trim())
		.filter(Boolean);
	const scheme = flags.scheme === 'light' || flags.scheme === 'dark' ? flags.scheme : null;
	const shotPath = typeof flags.shot === 'string' ? resolve(flags.shot) : null;
	const explicitUrl = typeof flags.url === 'string' ? flags.url : null;

	const wPort = Number(process.env.PORT) || 4175;
	let url = explicitUrl;
	let ephemeral = null;

	if (!url) {
		const liveUrl = `http://127.0.0.1:${wPort}/apps/compositor/web.html`;
		const live = await reachable(liveUrl);
		if (live.ok) {
			url = liveUrl;
		} else {
			const webBundle = join(SVELTE_QML_ROOT, 'dist', 'horizon', 'web.mjs');
			if (!existsSync(webBundle)) {
				execFileSync(process.execPath, ['build.mjs', '--web', '--quiet'], {
					cwd: SVELTE_QML_ROOT,
					env: { ...process.env, APP: '../../apps/compositor/src/App.svelte', OUT_DIR: 'dist/horizon' },
					stdio: 'pipe'
				});
			}
			ephemeral = await startStaticServer();
			url = ephemeral.url;
		}
	}

	const { chromium } = await import('@playwright/test');
	const browser = await chromium.launch({ headless: true });
	try {
		const context = await browser.newContext({
			viewport: { width: 1440, height: 900 },
			...(scheme ? { colorScheme: scheme } : {})
		});
		const page = await context.newPage();
		const errors = [];
		page.on('pageerror', (err) => errors.push(err.message));
		page.on('console', (msg) => {
			if (msg.type() === 'error') errors.push(msg.text());
		});
		await page.goto(url, { waitUntil: 'domcontentloaded' });
		await page.locator('[data-name="pane-p-main"]').waitFor({ state: 'visible', timeout: 15_000 });

		const elements = await page.evaluate((requested) => {
			const out = {};
			for (const name of requested) {
				const el = document.querySelector(`[data-name="${name}"]`);
				if (!el) {
					out[name] = null;
					continue;
				}
				const r = el.getBoundingClientRect();
				const cs = getComputedStyle(el);
				out[name] = {
					rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
					backgroundColor: cs.backgroundColor,
					color: cs.color,
					borderColor: cs.borderTopColor,
					opacity: cs.opacity,
					text: (el.textContent || '').trim().slice(0, 60)
				};
			}
			return out;
		}, names);

		const htmlScheme = await page.locator('html').getAttribute('data-scheme');
		if (shotPath) {
			mkdirSync(dirname(shotPath), { recursive: true });
			await page.screenshot({ path: shotPath });
		}

		console.log(
			JSON.stringify(
				{
					url,
					scheme: htmlScheme,
					...(shotPath ? { shot: shotPath } : {}),
					errors,
					elements
				},
				null,
				2
			)
		);
	} finally {
		await browser.close();
		if (ephemeral) ephemeral.server.close();
	}
}

async function main() {
	const [cmd, ...rest] = process.argv.slice(2);
	if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') {
		usage();
		return;
	}
	const { positional, flags } = parseFlags(rest);

	switch (cmd) {
		case 'status':
			await cmdStatus();
			break;
		case 'tree': {
			const params = {};
			if (flags.id) params.id = String(flags.id);
			if (flags.match) params.match = String(flags.match);
			if (flags.depth !== undefined) params.depth = Number(flags.depth);
			if (flags.limit !== undefined) params.limit = Number(flags.limit);
			const res = await call('tree', params);
			console.log(typeof res === 'string' ? res : JSON.stringify(res, null, 2));
			break;
		}
		case 'inspect': {
			if (!positional[0]) throw new Error('Usage: horizon-inspect.mjs inspect <id>');
			console.log(JSON.stringify(await call('inspect', { id: positional[0] }), null, 2));
			break;
		}
		case 'shot': {
			const outPath = resolve(typeof flags.out === 'string' ? flags.out : join(REPO_ROOT, 'rug', 'horizon-qt.png'));
			mkdirSync(dirname(outPath), { recursive: true });
			const params = { path: outPath };
			if (flags.id) params.id = String(flags.id);
			const res = await call('screenshot', params);
			const bytes = existsSync(outPath) ? statSync(outPath).size : 0;
			console.log(JSON.stringify({ path: outPath, bytes, ...(res && typeof res === 'object' ? res : {}) }, null, 2));
			break;
		}
		case 'click': {
			if (!positional[0]) throw new Error('Usage: horizon-inspect.mjs click <id>');
			console.log(JSON.stringify(await call('click', { id: positional[0] }), null, 2));
			break;
		}
		case 'type': {
			const params = {};
			if (flags.id) params.id = String(flags.id);
			if (flags.text !== undefined) params.text = String(flags.text);
			if (flags.key !== undefined) params.key = String(flags.key);
			console.log(JSON.stringify(await call('type', params), null, 2));
			break;
		}
		case 'sheet': {
			const params = positional[0] ? { path: positional[0] } : {};
			console.log(JSON.stringify(await call('sheet', params), null, 2));
			break;
		}
		case 'set-formula': {
			if (!positional[0] || positional[1] === undefined) {
				throw new Error('Usage: horizon-inspect.mjs set-formula <path> <expression>');
			}
			console.log(JSON.stringify(await call('setFormula', { path: positional[0], expression: positional[1] }), null, 2));
			break;
		}
		case 'reset-formulas': {
			const params = positional[0] ? { path: positional[0] } : {};
			console.log(JSON.stringify(await call('resetFormulas', params), null, 2));
			break;
		}
		case 'web-probe':
			await cmdWebProbe(flags);
			break;
		default:
			throw new Error(`Unknown subcommand "${cmd}". Run with --help for usage.`);
	}
}

main().catch((err) => {
	console.error(`horizon-inspect: ${err.message}`);
	process.exit(1);
});
