#!/usr/bin/env node
/**
 * One-command live Qt + web inspector for Horizon Stage.
 *
 * Replaces ad-hoc lsof/ps/curl/PIL probing with compact JSON outputs.
 * Run `node scripts/horizon-inspect.mjs --help` for subcommands.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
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
                                       Probe computed styles/rects in headless Chromium (and optional PNG)
  record [--target qt|web|both] [--qt-mode offscreen|live] [--preset default|marketing]
         [--script PATH.json] [--size WxH] [--dpr 1|1.5|2] [--max-width PX]
         [--fps 30|60] [--slowmo 1] [--pace 1] [--zoom-ms 420] [--cursor-ms MS]
         [--duration 2200] [--format mp4|gif|both] [--scheme dark|light]
         [--slug latest] [--out-dir docs/artifacts/captures]
         [--steps "click:id,dblclick:id,rclick:id,hover:id,drag:a->b,zoom:id@1.5:500,key:K,wait:400"]
                                       Record Qt (default: headless 30/60fps) and/or Web clips + events.json`);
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
		if (live.ok && live.status !== 404) {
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseSteps(raw) {
	if (!raw || typeof raw !== 'string') return [];
	return raw
		.split(',')
		.map((s) => s.trim())
		.filter(Boolean)
		.map((tok) => {
			const idx = tok.indexOf(':');
			if (idx === -1) return { op: 'click', arg: tok };
			return { op: tok.slice(0, idx).trim().toLowerCase(), arg: tok.slice(idx + 1).trim() };
		});
}

function fileMeta(p) {
	if (!existsSync(p)) return null;
	return { path: p, bytes: statSync(p).size };
}

function encodeFromFrames(pattern, framerate, outBase, format, maxWidth = 1280) {
	const out = {};
	const mp4Path = `${outBase}.mp4`;
	const gifPath = `${outBase}.gif`;
	const capW = Math.max(320, Math.round(maxWidth));
	if (format === 'mp4' || format === 'both') {
		execFileSync(
			'ffmpeg',
			[
				'-y', '-loglevel', 'error',
				'-framerate', framerate.toFixed(2),
				'-i', pattern,
				'-vf', `scale='min(${capW},iw)':-2`,
				'-c:v', 'libx264', '-preset', 'fast', '-crf', '22',
				'-pix_fmt', 'yuv420p', '-movflags', '+faststart',
				mp4Path
			],
			{ stdio: 'pipe' }
		);
		out.mp4 = fileMeta(mp4Path);
	}
	if (format === 'gif' || format === 'both') {
		const palette = `${outBase}.palette.png`;
		const srcForGif = existsSync(mp4Path) ? mp4Path : pattern;
		const inputArgs = existsSync(mp4Path) ? ['-i', srcForGif] : ['-framerate', framerate.toFixed(2), '-i', srcForGif];
		const gifFps = framerate >= 20 ? 15 : 10;
		execFileSync(
			'ffmpeg',
			['-y', '-loglevel', 'error', ...inputArgs, '-vf', `fps=${gifFps},scale='min(960,iw)':-1:flags=lanczos,palettegen`, palette],
			{ stdio: 'pipe' }
		);
		execFileSync(
			'ffmpeg',
			['-y', '-loglevel', 'error', ...inputArgs, '-i', palette, '-lavfi', `fps=${gifFps},scale='min(960,iw)':-1:flags=lanczos[x];[x][1:v]paletteuse`, gifPath],
			{ stdio: 'pipe' }
		);
		rmSync(palette, { force: true });
		out.gif = fileMeta(gifPath);
	}
	return out;
}

function encodeFromVideo(videoPath, outBase, format, slowmo = 1) {
	const out = {};
	const mp4Path = `${outBase}.mp4`;
	const gifPath = `${outBase}.gif`;
	const ptsPrefix = slowmo > 1.001 ? `setpts=${slowmo.toFixed(3)}*PTS,` : '';
	if (format === 'mp4' || format === 'both') {
		execFileSync(
			'ffmpeg',
			[
				'-y', '-loglevel', 'error',
				'-i', videoPath,
				'-vf', `${ptsPrefix}scale='min(1280,iw)':-2`,
				'-c:v', 'libx264', '-preset', 'fast', '-crf', '24',
				'-pix_fmt', 'yuv420p', '-movflags', '+faststart',
				mp4Path
			],
			{ stdio: 'pipe' }
		);
		out.mp4 = fileMeta(mp4Path);
	}
	if (format === 'gif' || format === 'both') {
		const palette = `${outBase}.palette.png`;
		const srcForGif = existsSync(mp4Path) ? mp4Path : videoPath;
		const gifPrefix = existsSync(mp4Path) ? '' : ptsPrefix;
		execFileSync(
			'ffmpeg',
			['-y', '-loglevel', 'error', '-i', srcForGif, '-vf', `${gifPrefix}fps=12,scale='min(960,iw)':-1:flags=lanczos,palettegen`, palette],
			{ stdio: 'pipe' }
		);
		execFileSync(
			'ffmpeg',
			['-y', '-loglevel', 'error', '-i', srcForGif, '-i', palette, '-lavfi', `${gifPrefix}fps=12,scale='min(960,iw)':-1:flags=lanczos[x];[x][1:v]paletteuse`, gifPath],
			{ stdio: 'pipe' }
		);
		rmSync(palette, { force: true });
		out.gif = fileMeta(gifPath);
	}
	return out;
}

async function runQtSteps(steps) {
	for (const step of steps) {
		if (step.op === 'wait') {
			await sleep(Math.max(0, Number(step.arg) || 0));
		} else if (step.op === 'click') {
			await call('click', { id: step.arg });
		} else if (step.op === 'dblclick') {
			await call('click', { id: step.arg });
			await sleep(40);
			await call('click', { id: step.arg });
		} else if (step.op === 'key') {
			await call('type', { key: step.arg });
		}
	}
}

async function recordQt({ slug, outDir, fps, slowmo, duration, format, steps }) {
	const dPort = hubPort();
	const hub = await reachable(`http://127.0.0.1:${dPort}/`);
	if (!hub.ok) return { skipped: true, reason: `devtools hub :${dPort} not reachable` };
	const tmpDir = join(REPO_ROOT, 'rug', `.clip-qt-${Date.now()}`);
	mkdirSync(tmpDir, { recursive: true });
	try {
		const startedAt = Date.now();
		let done = false;
		let frameIdx = 0;
		const frameInterval = Math.max(16, Math.round(1000 / Math.max(2, Math.min(30, fps))));
		const driver = (async () => {
			await sleep(200);
			await runQtSteps(steps);
			await sleep(350);
			const elapsed = Date.now() - startedAt;
			if (elapsed < duration) await sleep(duration - elapsed);
			done = true;
		})();
		while (!done) {
			const t0 = Date.now();
			const framePath = join(tmpDir, `frame_${String(frameIdx).padStart(4, '0')}.png`);
			await call('screenshot', { path: framePath });
			if (existsSync(framePath)) frameIdx += 1;
			const wait = frameInterval - (Date.now() - t0);
			if (wait > 0) await sleep(wait);
		}
		await driver;
		const elapsedSec = Math.max(0.5, (Date.now() - startedAt) / 1000);
		if (frameIdx === 0) return { skipped: true, reason: 'no frames captured' };
		const actualFps = Math.max(2, Math.min(30, frameIdx / elapsedSec));
		const encodeFps = Math.max(1, actualFps / slowmo);
		const outBase = join(outDir, `${slug}-qt`);
		const files = encodeFromFrames(join(tmpDir, 'frame_%04d.png'), encodeFps, outBase, format);
		return {
			mode: 'live',
			frames: frameIdx,
			duration_ms: Math.round((frameIdx / encodeFps) * 1000),
			fps: Number(encodeFps.toFixed(1)),
			slowmo,
			...files
		};
	} finally {
		rmSync(tmpDir, { recursive: true, force: true });
	}
}

async function runWebSteps(page, steps) {
	for (const step of steps) {
		if (step.op === 'wait') {
			await page.waitForTimeout(Math.max(0, Number(step.arg) || 0));
		} else if (step.op === 'click') {
			await page.locator(`[data-name="${step.arg}"]`).click();
		} else if (step.op === 'dblclick') {
			await page.locator(`[data-name="${step.arg}"]`).dblclick();
		} else if (step.op === 'rclick') {
			await page.locator(`[data-name="${step.arg}"]`).click({ button: 'right' });
		} else if (step.op === 'key') {
			await page.keyboard.press(step.arg);
		} else if (step.op === 'viewport') {
			const m = step.arg.match(/^(\d+)x(\d+)$/);
			if (m) await page.setViewportSize({ width: Number(m[1]), height: Number(m[2]) });
		}
	}
}

async function recordWeb({ slug, outDir, slowmo, duration, format, scheme, steps }) {
	const wPort = Number(process.env.PORT) || 4175;
	let url = null;
	let ephemeral = null;
	const liveUrl = `http://127.0.0.1:${wPort}/apps/compositor/web.html`;
	const live = await reachable(liveUrl);
	if (live.ok && live.status !== 404) {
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
	const tmpDir = join(REPO_ROOT, 'rug', `.clip-web-${Date.now()}`);
	mkdirSync(tmpDir, { recursive: true });
	const { chromium } = await import('@playwright/test');
	const browser = await chromium.launch({ headless: true });
	let videoPath = null;
	const startedAt = Date.now();
	try {
		const context = await browser.newContext({
			viewport: { width: 1280, height: 800 },
			recordVideo: { dir: tmpDir, size: { width: 1280, height: 800 } },
			...(scheme ? { colorScheme: scheme } : {})
		});
		const page = await context.newPage();
		const video = page.video();
		await page.goto(url, { waitUntil: 'domcontentloaded' });
		await page.locator('[data-name="pane-p-main"]').waitFor({ state: 'visible', timeout: 15_000 });
		await page.waitForTimeout(250);
		await runWebSteps(page, steps);
		await page.waitForTimeout(350);
		const elapsed = Date.now() - startedAt;
		if (elapsed < duration) await page.waitForTimeout(duration - elapsed);
		await context.close();
		videoPath = await video.path();
		const outBase = join(outDir, `${slug}-web`);
		const files = encodeFromVideo(videoPath, outBase, format, slowmo);
		return { url, duration_ms: Math.round((Date.now() - startedAt) * slowmo), slowmo, ...files };
	} finally {
		await browser.close();
		if (ephemeral) ephemeral.server.close();
		rmSync(tmpDir, { recursive: true, force: true });
	}
}

async function recordQtOffscreen({
	slug, outDir, fps, slowmo, duration, format, steps, preset, width, height, dpr, maxWidth, pace, uiSpeed, zoomMs, cursorMs
}) {
	const targetFps = Math.max(2, Math.min(60, fps));
	const captureFps = Math.max(2, Math.min(120, Math.round(targetFps * slowmo)));
	const encodeFps = Math.max(2, captureFps / slowmo);
	const clipMetaDir = join(SVELTE_QML_ROOT, 'dist', 'horizon-clip');
	const jobPath = join(clipMetaDir, 'job.json');
	const tmpDir = join(REPO_ROOT, 'rug', `.clip-qt-offscreen-${Date.now()}`);
	mkdirSync(clipMetaDir, { recursive: true });
	mkdirSync(tmpDir, { recursive: true });
	try {
		execFileSync(process.execPath, ['build.mjs', '--quiet'], {
			cwd: SVELTE_QML_ROOT,
			env: { ...process.env, APP: '../../apps/compositor/src/App.svelte', OUT_DIR: 'dist/horizon-check' },
			stdio: 'pipe'
		});
		writeFileSync(
			jobPath,
			JSON.stringify(
				{ frameDir: tmpDir, fps: captureFps, duration, width, height, dpr, pace, uiSpeed, zoomMs, cursorMs, preset, steps },
				null,
				2
			)
		);
		const runnerOut = execFileSync('qmltestrunner', ['-input', 'scripts/qt-record-clip.qml'], {
			cwd: SVELTE_QML_ROOT,
			env: {
				...process.env,
				QT_QPA_PLATFORM: 'offscreen',
				QML_XHR_ALLOW_FILE_READ: '1',
				QT_LOGGING_RULES: 'qt.qml.usedbeforedeclared=false'
			},
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'pipe']
		});
		let eventsFile = null;
		const evMatch = String(runnerOut).match(/CLIP_EVENTS_JSON:(\[.*\])/);
		if (evMatch) {
			const eventsPath = join(outDir, `${slug}-events.json`);
			const parsedEvents = JSON.parse(evMatch[1]);
			writeFileSync(
				eventsPath,
				JSON.stringify(
					{
						slug,
						target: 'qt',
						preset,
						width,
						height,
						dpr,
						pixel_width: Math.round((width * dpr) / 2) * 2,
						pixel_height: Math.round((height * dpr) / 2) * 2,
						fps: Number(encodeFps.toFixed(1)),
						slowmo,
						pace,
						ui_speed: uiSpeed,
						events: parsedEvents
					},
					null,
					2
				) + '\n'
			);
			eventsFile = fileMeta(eventsPath);
		}
		const frames = readdirSync(tmpDir).filter((f) => f.endsWith('.bmp')).length;
		if (frames === 0) return { skipped: true, reason: 'no offscreen frames captured' };
		const outBase = join(outDir, `${slug}-qt`);
		const files = encodeFromFrames(join(tmpDir, 'frame_%04d.bmp'), encodeFps, outBase, format, maxWidth);
		return {
			mode: 'offscreen',
			preset,
			width,
			height,
			dpr,
			pixel_width: Math.round((width * dpr) / 2) * 2,
			pixel_height: Math.round((height * dpr) / 2) * 2,
			frames,
			capture_fps: captureFps,
			fps: Number(encodeFps.toFixed(1)),
			slowmo,
			pace,
			ui_speed: uiSpeed,
			duration_ms: Math.round((frames / encodeFps) * 1000),
			...(eventsFile ? { events: eventsFile } : {}),
			...files
		};
	} finally {
		rmSync(tmpDir, { recursive: true, force: true });
		rmSync(jobPath, { force: true });
	}
}

function loadShotScript(scriptFlag) {
	if (!scriptFlag || typeof scriptFlag !== 'string') return null;
	const full = existsSync(resolve(scriptFlag))
		? resolve(scriptFlag)
		: resolve(REPO_ROOT, scriptFlag);
	return JSON.parse(readFileSync(full, 'utf8'));
}

async function cmdRecord(flags) {
	const scriptCfg = loadShotScript(flags.script);
	const target = String(flags.target || scriptCfg?.target || 'both').toLowerCase();
	const qtMode = String(flags['qt-mode'] || scriptCfg?.qtMode || 'offscreen').toLowerCase();
	const preset = String(flags.preset || scriptCfg?.preset || 'default').toLowerCase();
	const slug = String(flags.slug || scriptCfg?.slug || 'latest').replace(/[^a-zA-Z0-9._-]+/g, '-');
	const outDir = resolve(
		typeof flags['out-dir'] === 'string'
			? flags['out-dir']
			: scriptCfg?.outDir
				? resolve(REPO_ROOT, scriptCfg.outDir)
				: join(REPO_ROOT, 'docs', 'artifacts', 'captures')
	);
	const sizeStr = String(flags.size || scriptCfg?.size || '1280x800');
	const sm = sizeStr.match(/^(\d+)x(\d+)$/);
	const width = sm ? Number(sm[1]) : 1280;
	const height = sm ? Number(sm[2]) : 800;
	const defaultDpr = preset === 'marketing' ? 2 : 1;
	const dpr = Math.max(1, Math.min(3, Number(flags.dpr || scriptCfg?.dpr) || defaultDpr));
	const maxWidth = Math.max(
		320,
		Number(flags['max-width'] || scriptCfg?.maxWidth) || Math.round(width * dpr)
	);
	const defaultFps = qtMode === 'live' ? 12 : preset === 'marketing' ? 60 : 30;
	const fps = Math.max(2, Math.min(60, Number(flags.fps || scriptCfg?.fps) || defaultFps));
	const slowmo = Math.max(1, Math.min(8, Number(flags.slowmo || scriptCfg?.slowmo) || 1));
	const pace = Math.max(0.25, Math.min(4.0, Number(flags.pace || scriptCfg?.pace) || 1));
	const uiSpeed = Math.max(0.25, Math.min(3.0, Number(flags['ui-speed'] || scriptCfg?.uiSpeed) || 1));
	const zoomMs = Math.max(80, Number(flags['zoom-ms'] || scriptCfg?.zoomMs) || 420);
	const cursorMs = Number(flags['cursor-ms'] || scriptCfg?.cursorMs) || 0;
	const duration = Math.max(300, Number(flags.duration || scriptCfg?.duration) || 2200);
	const format = String(flags.format || scriptCfg?.format || 'both').toLowerCase();
	const scheme = flags.scheme === 'light' || flags.scheme === 'dark' ? flags.scheme : scriptCfg?.scheme || null;
	const steps =
		typeof flags.steps === 'string'
			? parseSteps(flags.steps)
			: Array.isArray(scriptCfg?.steps)
				? scriptCfg.steps.map((s) => (typeof s === 'string' ? parseSteps(s)[0] : s)).filter(Boolean)
				: [];
	mkdirSync(outDir, { recursive: true });
	const result = { slug, out_dir: outDir, preset, format, slowmo, pace, ui_speed: uiSpeed, steps: steps.length };
	if (target === 'qt' || target === 'both') {
		result.qt =
			qtMode === 'live'
				? await recordQt({ slug, outDir, fps, slowmo, duration, format, steps })
				: await recordQtOffscreen({
						slug, outDir, fps, slowmo, duration, format, steps, preset, width, height, dpr, maxWidth, pace, uiSpeed, zoomMs, cursorMs
					});
	}
	if (target === 'web' || target === 'both') {
		result.web = await recordWeb({ slug, outDir, slowmo, duration, format, scheme, steps });
	}
	console.log(JSON.stringify(result, null, 2));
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
		case 'record':
			await cmdRecord(flags);
			break;
		default:
			throw new Error(`Unknown subcommand "${cmd}". Run with --help for usage.`);
	}
}

main().catch((err) => {
	console.error(`horizon-inspect: ${err.message}`);
	process.exit(1);
});
