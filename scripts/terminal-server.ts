#!/usr/bin/env bun
/**
 * PTY bridge for the terminal pane.
 *
 * The demo runs under Vite (Node) in dev and under Electrobun's Bun main process in
 * the desktop build. Bun has a native PTY (`Bun.spawn({ terminal })`), so this sidecar
 * owns the shells and Vite proxies `/api/terminal` here.
 *
 * Protocol (JSON over WebSocket, same origin):
 *   client → server  { type: 'input', data: string }
 *                    { type: 'resize', cols: number, rows: number }
 *   server → client  { type: 'output', data: string }
 *                    { type: 'exit', code: number }
 *                    { type: 'error', message: string }
 *
 * `createTerminalBridge()` is shared with the Electrobun main process so the desktop
 * bundle serves the same endpoint on its loopback origin.
 */
export interface TerminalSocketData {
	cols: number;
	rows: number;
}

interface TerminalProcess {
	proc: ReturnType<typeof Bun.spawn>;
	terminal: NonNullable<ReturnType<typeof Bun.spawn>['terminal']>;
}

const MAX_COLS = 500;
const MAX_ROWS = 300;

export function shellInvocationArgs(shellPath: string): string[] {
	const name = shellPath.split('/').pop() ?? '';
	switch (name) {
		case 'bash':
		case 'zsh':
		case 'sh':
			return ['-il'];
		case 'fish':
			return ['-l'];
		default:
			return ['-l'];
	}
}

export function resolveShell(): string {
	if (process.env.SHELL) return process.env.SHELL;
	return process.platform === 'darwin' ? '/bin/zsh' : '/bin/sh';
}

function clampDimension(value: unknown, fallback: number, max: number): number {
	const n = typeof value === 'number' ? value : Number(value);
	if (!Number.isFinite(n) || n <= 0) return fallback;
	return Math.max(2, Math.min(Math.round(n), max));
}

/**
 * Wire the `/api/terminal` WebSocket endpoint onto a `Bun.serve` instance.
 * Returns `upgrade` for `fetch` and the `websocket` handler for `Bun.serve`.
 */
export function createTerminalBridge() {
	const sessions = new Map<object, TerminalProcess>();
	const decoder = new TextDecoder();

	return {
		/** Call from `fetch` for any request whose pathname is `/api/terminal`. */
		upgrade(
			request: Request,
			server: { upgrade: (req: Request, opts: { data: TerminalSocketData }) => boolean }
		) {
			const url = new URL(request.url);
			const cols = clampDimension(url.searchParams.get('cols'), 80, MAX_COLS);
			const rows = clampDimension(url.searchParams.get('rows'), 24, MAX_ROWS);
			return server.upgrade(request, { data: { cols, rows } });
		},
		websocket: {
			open(ws: {
				data: TerminalSocketData;
				send: (data: string) => void;
				close: (code?: number, reason?: string) => void;
			}) {
				const id = ws as unknown as object;
				const send = (payload: unknown) => {
					try {
						ws.send(JSON.stringify(payload));
					} catch {
						// socket already gone
					}
				};
				const shell = resolveShell();
				const { cols, rows } = ws.data;
				let proc: ReturnType<typeof Bun.spawn>;
				try {
					proc = Bun.spawn([shell, ...shellInvocationArgs(shell)], {
						cwd: process.env.TERMINAL_CWD || process.cwd(),
						env: {
							...process.env,
							TERM: 'xterm-256color',
							COLORTERM: 'truecolor',
							FORCE_COLOR: '1'
						},
						terminal: {
							cols,
							rows,
							data(_terminal, data) {
								const text =
									typeof data === 'string' ? data : decoder.decode(data, { stream: true });
								if (text) send({ type: 'output', data: text });
							}
						}
					});
				} catch (error) {
					send({ type: 'error', message: error instanceof Error ? error.message : String(error) });
					ws.close(1011, 'Failed to spawn shell');
					return;
				}
				const terminal = proc.terminal;
				if (!terminal) {
					send({ type: 'error', message: 'Shell has no PTY' });
					ws.close(1011, 'Shell has no PTY');
					return;
				}
				sessions.set(id, { proc, terminal });
				void proc.exited
					.catch(() => 0)
					.then((code) => {
						sessions.delete(id);
						send({ type: 'exit', code: typeof code === 'number' ? code : 0 });
						ws.close(1000, 'Shell exited');
					});
			},
			message(ws: { data: TerminalSocketData }, message: string | Uint8Array) {
				const id = ws as unknown as object;
				const session = sessions.get(id);
				if (!session || typeof message !== 'string') return;
				let msg: { type?: string; data?: string; cols?: number; rows?: number };
				try {
					msg = JSON.parse(message);
				} catch {
					return;
				}
				if (msg.type === 'input' && typeof msg.data === 'string') {
					session.terminal.write(msg.data);
				} else if (msg.type === 'resize') {
					session.terminal.resize(
						clampDimension(msg.cols, 80, MAX_COLS),
						clampDimension(msg.rows, 24, MAX_ROWS)
					);
				}
			},
			close(ws: object) {
				const session = sessions.get(ws);
				if (!session) return;
				sessions.delete(ws);
				try {
					session.terminal.close();
				} catch {
					// already closed
				}
				try {
					session.proc.kill();
				} catch {
					// already exited
				}
			}
		}
	};
}

if (import.meta.main) {
	const port = Number(process.env.TERMINAL_PORT ?? 7788);
	const bridge = createTerminalBridge();
	try {
		const server = Bun.serve({
			hostname: '127.0.0.1',
			port,
			fetch(request, bunServer) {
				const { pathname } = new URL(request.url);
				if (pathname === '/api/terminal') {
					if (bridge.upgrade(request, bunServer)) return undefined;
					return new Response('Upgrade required', { status: 426 });
				}
				if (pathname === '/health') {
					return Response.json({ ok: true, runtime: 'bun', version: Bun.version });
				}
				return new Response('Not found', { status: 404 });
			},
			websocket: bridge.websocket as never
		});
		console.log(`[terminal-bridge] listening on http://127.0.0.1:${server.port}`);
	} catch (error) {
		// A second dev server can share the first bridge; only a real failure is loud.
		const message = error instanceof Error ? error.message : String(error);
		if (/address already in use|EADDRINUSE/i.test(message)) {
			console.log(`[terminal-bridge] port ${port} already served; reusing it`);
			process.exit(0);
		}
		console.error(`[terminal-bridge] failed to start: ${message}`);
		process.exit(1);
	}
}
