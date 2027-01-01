/**
 * Electrobun main process for the turtleOS Stage (ADR-0002).
 *
 * Dev: if the Vite dev server is reachable it is loaded directly, so HMR and
 * the live graph transport work as in the browser.
 *
 * Prod: the bundled adapter-static SPA is served over HTTP from a loopback
 * `Bun.serve`. `views://` cannot serve the SPA root — `views://mainview/` 404s
 * and `views://mainview/index.html` hands SvelteKit a pathname it cannot route —
 * and a real origin is also what the graph transport (fetch + SSE) wants.
 *
 * The graph is not owned here — the host talks to the turtleOS supervisor over
 * HTTP/SSE (src/routes/compositor/transport.ts). Point it with `STAGE_GRAPH_URL`
 * (or `?graph=` in the dev URL).
 */
import { startAgentDeskLog, wireAgentDeskLog } from './agentDeskLog.ts';
import { createTerminalBridge } from '../../../scripts/terminal-server.ts';
import { ApplicationMenu, BrowserWindow, Updater } from 'electrobun/main';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, sep } from 'node:path';

// `localhost`, not `127.0.0.1` — Vite binds IPv6 loopback on macOS.
const DEV_URL = process.env.STAGE_DEV_URL ?? 'http://localhost:7777/';

// import.meta.url is the bundled main at <Resources>/app/bun/index.js; the SPA
// (electrobun copy map) lands at <Resources>/app/views/mainview/. Decode `%20`
// so app names with spaces resolve.
const WEB_ROOT = decodeURIComponent(new URL('../views/mainview/', import.meta.url).pathname);

const MIME: Record<string, string> = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.mjs': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json',
	'.svg': 'image/svg+xml',
	'.png': 'image/png',
	'.ico': 'image/x-icon',
	'.woff2': 'font/woff2',
	'.wasm': 'application/wasm',
	'.map': 'application/json'
};

/** Serve the SPA with history fallback so SvelteKit sees a real origin + `/`. */
function startWebServer() {
	const terminalBridge = createTerminalBridge();
	return Bun.serve({
		hostname: '127.0.0.1',
		port: 0,
		fetch(req, server) {
			try {
				const url = new URL(req.url);
				if (url.pathname === '/api/terminal') {
					if (terminalBridge.upgrade(req, server)) return undefined;
					return new Response('Upgrade required', { status: 426 });
				}
				const rel = normalize(decodeURIComponent(url.pathname))
					.split(/[/\\]/)
					.filter((part) => part && part !== '..' && part !== '.')
					.join(sep);
				let target = rel ? join(WEB_ROOT, rel) : join(WEB_ROOT, 'index.html');
				if (!existsSync(target) || !statSync(target).isFile()) {
					target = join(WEB_ROOT, 'index.html');
				}
				return new Response(readFileSync(target), {
					headers: { 'content-type': MIME[extname(target)] ?? 'application/octet-stream' }
				});
			} catch (e) {
				console.log(`[stage] serve error: ${(e as Error).message}`);
				return new Response(`serve error: ${(e as Error).message}`, { status: 500 });
			}
		},
		websocket: terminalBridge.websocket as never
	});
}

async function resolveViewUrl(): Promise<string> {
	try {
		const channel = await Updater.localInfo.channel();
		if (channel === 'dev') {
			const res = await fetch(DEV_URL, { method: 'HEAD' });
			if (res.status < 400) {
				console.log(`[stage] dev server → ${DEV_URL}`);
				return DEV_URL;
			}
			console.log(`[stage] dev server ${DEV_URL} → HTTP ${res.status}; using bundle`);
		}
	} catch (e) {
		console.log(`[stage] dev server ${DEV_URL} unreachable: ${(e as Error).message}`);
	}
	const server = startWebServer();
	const url = `http://127.0.0.1:${server.port}/`;
	console.log(`[stage] bundled SPA → ${url}`);
	return url;
}

/** Safari / Chrome-style inspector chord (⌘⌥I on macOS). */
const DEVTOOLS_ACCELERATOR = process.platform === 'darwin' ? 'Command+Option+I' : 'Control+Shift+I';

/** Matches the `tab.new` alias in the web app (Omarchy Super+Space, Super → Ctrl). */
const NEW_TAB_ACCELERATOR = 'Control+Space';

// Electrobun drops the menu if `setApplicationMenu` runs after an `await`
// between it and `new BrowserWindow` (blackboardsh/electrobun#136), so the menu
// is installed first and handlers reach the window through this reference.
let mainWindow: BrowserWindow | undefined;

function setupApplicationMenu() {
	ApplicationMenu.setApplicationMenu([
		{
			label: 'turtleOS Stage',
			submenu: [
				{ role: 'about' },
				{ type: 'separator' },
				{ role: 'hide' },
				{ role: 'hideOthers' },
				{ role: 'showAll' },
				{ type: 'separator' },
				{ role: 'quit' }
			]
		},
		{
			label: 'File',
			submenu: [
				{ label: 'New Tab', action: 'new-tab', accelerator: NEW_TAB_ACCELERATOR },
				{ type: 'separator' },
				{ role: 'close' }
			]
		},
		{
			label: 'Edit',
			submenu: [
				{ role: 'undo' },
				{ role: 'redo' },
				{ type: 'separator' },
				{ role: 'cut' },
				{ role: 'copy' },
				{ role: 'paste' },
				{ role: 'selectAll' }
			]
		},
		{
			label: 'View',
			submenu: [
				{
					label: 'Toggle Developer Tools',
					action: 'toggle-devtools',
					accelerator: DEVTOOLS_ACCELERATOR
				}
			]
		}
	]);

	ApplicationMenu.on('application-menu-clicked', (event: unknown) => {
		const action = (event as { data?: { action?: string } }).data?.action;
		if (action === 'new-tab') {
			mainWindow?.webview.executeJavascript(
				"window.__stageInvoke && window.__stageInvoke('tab.new')"
			);
		} else if (action === 'toggle-devtools') {
			mainWindow?.webview.toggleDevTools();
		}
	});
}

const url = await resolveViewUrl();

setupApplicationMenu();

mainWindow = new BrowserWindow({
	title: 'turtleOS · Stage',
	url,
	frame: {
		width: 1440,
		height: 900,
		x: 120,
		y: 80
	}
});

const agentLogDir = process.env.STAGE_AGENT_LOG_DIR;
if (agentLogDir) {
	const agentLog = startAgentDeskLog(agentLogDir);
	wireAgentDeskLog(mainWindow, agentLog.endpoint);
	void agentLog;
}

console.log(`[stage] window → ${url}`);
// Keep a reference for the process lifetime (Electrobun owns the native window).
void mainWindow;
