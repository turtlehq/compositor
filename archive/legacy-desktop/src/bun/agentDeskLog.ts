/**
 * Desk-only log sink for Cursor agents debugging the Electrobun Stage host.
 * Enabled when `STAGE_AGENT_LOG_DIR` is set (see scripts/stage-dev.sh).
 * Not part of the compositor product surface.
 */
import type { BrowserWindow } from 'electrobun/main';
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const RENDERER_LOG = 'stage-renderer.log';

/** Dev loads Vite on localhost; ingest is 127.0.0.1 — browser preflights cross-origin POSTs. */
const INGEST_CORS = {
	'Access-Control-Allow-Origin': '*',
	'Access-Control-Allow-Methods': 'POST, OPTIONS',
	'Access-Control-Allow-Headers': 'content-type',
	'Access-Control-Max-Age': '86400'
};

function appendLine(logDir: string, file: string, line: string) {
	mkdirSync(logDir, { recursive: true });
	appendFileSync(join(logDir, file), `${line}\n`, { encoding: 'utf8' });
}

function formatRendererEntry(level: string, args: unknown[], ts?: number) {
	const stamp = ts ? new Date(ts).toISOString() : new Date().toISOString();
	const body = args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
	return `${stamp} [webview:${level}] ${body}`;
}

/** Loopback ingest for console / error lines forwarded from the webview. */
export function startAgentDeskLog(logDir: string) {
	appendLine(logDir, RENDERER_LOG, `# stage renderer log started ${new Date().toISOString()}`);

	const server = Bun.serve({
		hostname: '127.0.0.1',
		port: 0,
		fetch: async (req) => {
			const url = new URL(req.url);
			if (url.pathname !== '/__stage-agent-log') {
				return new Response('not found', { status: 404 });
			}
			if (req.method === 'OPTIONS') {
				return new Response(null, { status: 204, headers: INGEST_CORS });
			}
			if (req.method !== 'POST') {
				return new Response('not found', { status: 404 });
			}
			try {
				const payload = (await req.json()) as {
					level?: string;
					args?: unknown[];
					ts?: number;
				};
				const level = payload.level ?? 'log';
				const args = Array.isArray(payload.args) ? payload.args : [payload];
				appendLine(logDir, RENDERER_LOG, formatRendererEntry(level, args, payload.ts));
			} catch (e) {
				appendLine(
					logDir,
					RENDERER_LOG,
					formatRendererEntry('error', [`bad ingest payload: ${(e as Error).message}`])
				);
			}
			return new Response('ok', { headers: INGEST_CORS });
		}
	});

	const endpoint = `http://127.0.0.1:${server.port}/__stage-agent-log`;
	console.log(`[stage] agent desk log → ${logDir} (renderer → ${endpoint})`);

	return { endpoint, stop: () => server.stop() };
}

function injectRendererLogBridge(mainWindow: BrowserWindow, endpoint: string) {
	const js = `(function () {
  if (window.__stageAgentDeskLog) return;
  window.__stageAgentDeskLog = true;
  var endpoint = ${JSON.stringify(endpoint)};
  function send(level, args) {
    try {
      fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          level: level,
          args: Array.prototype.map.call(args, function (a) {
            if (a instanceof Error) return a.stack || a.message;
            try { return typeof a === 'string' ? a : JSON.stringify(a); } catch (_) { return String(a); }
          }),
          ts: Date.now()
        }),
        keepalive: true
      });
    } catch (_) {}
  }
  ['log', 'warn', 'error', 'info', 'debug'].forEach(function (m) {
    var orig = console[m];
    if (!orig) return;
    console[m] = function () {
      send(m, arguments);
      return orig.apply(console, arguments);
    };
  });
  window.addEventListener('error', function (e) {
    send('uncaught', [e.message, e.filename + ':' + e.lineno + ':' + e.colno]);
  });
  window.addEventListener('unhandledrejection', function (e) {
    send('unhandledrejection', [e.reason]);
  });
})();`;

	mainWindow.webview.executeJavascript(js);
}

/** Forward WKWebView console + window errors into `rug/stage-renderer.log`. */
export function wireAgentDeskLog(mainWindow: BrowserWindow, endpoint: string) {
	const inject = () => injectRendererLogBridge(mainWindow, endpoint);
	mainWindow.webview.on('dom-ready', () => inject());
	mainWindow.webview.on('did-navigate', () => inject());
	mainWindow.webview.on('did-navigate-in-page', () => inject());
}
