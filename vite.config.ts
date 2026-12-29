import { spawn, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, type Plugin } from 'vite';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const TERMINAL_BRIDGE_PORT = Number(process.env['TERMINAL_PORT'] ?? 7788);
const TERMINAL_TARGET = `http://127.0.0.1:${TERMINAL_BRIDGE_PORT}`;

/**
 * The PTY bridge needs Bun's native `terminal` API; Vite itself runs on Node.
 * Start the Bun sidecar with the dev/preview server and let the proxy carry the
 * WebSocket upgrade at `/api/terminal`. `HORIZON_TERMINAL_BRIDGE=0` opts out.
 */
function terminalBridge(): Plugin {
	let child: ChildProcess | null = null;

	function start(logger: { info: (msg: string) => void; warn: (msg: string) => void }) {
		if (process.env['HORIZON_TERMINAL_BRIDGE'] === '0' || child) return;
		try {
			child = spawn('bun', ['run', `${ROOT}scripts/terminal-server.ts`], {
				env: { ...process.env, TERMINAL_PORT: String(TERMINAL_BRIDGE_PORT) },
				stdio: 'inherit'
			});
			child.on('error', (error) => {
				logger.warn(
					`[terminal-bridge] could not start (${error.message}); terminal panes will show offline`
				);
				child = null;
			});
			child.on('exit', () => {
				child = null;
			});
		} catch (error) {
			logger.warn(
				`[terminal-bridge] could not start (${error instanceof Error ? error.message : String(error)}); terminal panes will show offline`
			);
		}
	}

	function stop() {
		const running = child;
		child = null;
		if (!running) return;
		running.kill();
	}

	return {
		name: 'horizon-terminal-bridge',
		apply: 'serve',
		configureServer(server) {
			start(server.config.logger);
			server.httpServer?.once('close', stop);
		},
		configurePreviewServer(server) {
			start(server.config.logger);
			server.httpServer?.once('close', stop);
		}
	};
}

export default defineConfig({
	plugins: [tailwindcss(), sveltekit(), terminalBridge()],
	// strictPort: a second `pnpm dev` must fail loudly instead of silently grabbing
	// another port. Multiple dev servers share node_modules/.vite, and a second one
	// clobbers the optimizer output the first is serving — which strands the browser
	// on an orphaned runtime chunk whose init_operations() never ran (manifesting as
	// "undefined is not an object (evaluating 'first_child_getter.call')" from bits-ui).
	server: {
		// Match Playwright / agent-smoke health URL (127.0.0.1), not IPv6-only [::1].
		host: '127.0.0.1',
		port: 7777,
		strictPort: true,
		proxy: {
			'/api/terminal': { target: TERMINAL_TARGET, ws: true, changeOrigin: true }
		}
	},
	preview: {
		host: '127.0.0.1',
		port: 7777,
		strictPort: true,
		proxy: {
			'/api/terminal': { target: TERMINAL_TARGET, ws: true, changeOrigin: true }
		}
	}
});
