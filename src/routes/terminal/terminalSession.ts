/**
 * Terminal session registry for pane views.
 *
 * One PTY session per terminal view id lives here, outside any Svelte component.
 * Pane bodies are snippets that mount/unmount on tab switch, pane drag, pin, and
 * popout; the session survives all of that and simply re-attaches its xterm
 * element into whichever host container is currently mounted.
 *
 * transport: same-origin WebSocket at `/api/terminal` (Vite proxy → Bun sidecar
 * in dev, Electrobun main process in the bundled desktop app). Bun owns the PTY
 * (`Bun.spawn({ terminal })`), so the browser never needs node-pty.
 */
import type { Terminal } from '@xterm/xterm';
import type { FitAddon } from '@xterm/addon-fit';

export type TerminalStatus = 'connecting' | 'running' | 'exited' | 'unavailable';

export interface TerminalSnapshot {
	status: TerminalStatus;
	message: string;
	exitCode: number | null;
}

type SocketMessage =
	| { type: 'output'; data: string }
	| { type: 'exit'; code?: number }
	| { type: 'error'; message?: string };

const THEME_READ_DELAY = 60;

function readColor(cssValue: string, property: 'background-color' | 'color'): string {
	if (typeof document === 'undefined') return '';
	const probe = document.createElement('div');
	probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;';
	probe.style.setProperty(property, cssValue);
	document.body.appendChild(probe);
	const value = getComputedStyle(probe).getPropertyValue(property).trim();
	probe.remove();
	return value;
}

function readTerminalTheme() {
	const background = readColor('var(--hl-layer-3)', 'background-color') || '#1f1d1c';
	const foreground = readColor('var(--hl-fg)', 'color') || '#ece7e2';
	const selection =
		readColor('color-mix(in srgb, var(--hl-local-accent) 32%, transparent)', 'background-color') ||
		'rgba(90, 182, 248, 0.32)';
	return {
		background,
		foreground,
		cursor: foreground,
		cursorAccent: background,
		selectionBackground: selection
	};
}

class TerminalSession {
	readonly sessionId: string;

	private xterm: Terminal | null = null;
	private fitAddon: FitAddon | null = null;
	private socket: WebSocket | null = null;
	private container: HTMLElement | null = null;
	private surfaceReady: Promise<void> | null = null;
	private disposables: Array<{ dispose(): void }> = [];
	private resizeObserver: ResizeObserver | null = null;
	private themeObserver: MutationObserver | null = null;
	private fitRaf = 0;
	private fitTimers: number[] = [];
	private themeTimer = 0;
	private pendingInput: string[] = [];
	private lastSize = { cols: 0, rows: 0 };
	private disposed = false;
	private listeners = new Set<(snapshot: TerminalSnapshot) => void>();

	private state: TerminalSnapshot = {
		status: 'connecting',
		message: 'Connecting to shell…',
		exitCode: null
	};

	constructor(sessionId: string) {
		this.sessionId = sessionId;
	}

	snapshot(): TerminalSnapshot {
		return this.state;
	}

	subscribe(listener: (snapshot: TerminalSnapshot) => void): () => void {
		this.listeners.add(listener);
		listener(this.state);
		return () => {
			this.listeners.delete(listener);
		};
	}

	private setState(next: TerminalSnapshot) {
		this.state = next;
		for (const listener of this.listeners) listener(next);
	}

	/** Mount the xterm surface into a panel host. Idempotent; moves hosts safely. */
	attach(container: HTMLElement) {
		if (this.disposed) return;
		this.container = container;
		this.watchResize(container);
		this.watchTheme();
		this.connect();
		void this.ensureSurface().then(() => {
			if (this.disposed || this.container !== container || !this.xterm) return;
			if (!this.xterm.element) {
				this.xterm.open(container);
			} else if (this.xterm.element.parentElement !== container) {
				container.replaceChildren(this.xterm.element);
			}
			this.applyTheme();
			this.scheduleFit();
		});
	}

	/** Called when the host unmounts (tab switch, drag, pin, close). Keeps the PTY. */
	detach(container: HTMLElement) {
		if (this.container !== container) return;
		this.container = null;
		this.resizeObserver?.disconnect();
		this.resizeObserver = null;
		if (this.xterm?.element && this.xterm.element.parentElement === container) {
			container.replaceChildren();
		}
	}

	/** Reconnect and start a fresh shell in the same surface. */
	restart() {
		if (this.disposed) return;
		this.closeSocket();
		this.pendingInput = [];
		this.lastSize = { cols: 0, rows: 0 };
		this.xterm?.reset();
		this.setState({ status: 'connecting', message: 'Connecting to shell…', exitCode: null });
		this.connect();
		if (this.container) this.scheduleFit();
	}

	focus() {
		this.xterm?.focus();
	}

	dispose() {
		if (this.disposed) return;
		this.disposed = true;
		this.closeSocket();
		this.teardownObservation();
		if (this.fitRaf) cancelAnimationFrame(this.fitRaf);
		this.fitRaf = 0;
		for (const timer of this.fitTimers) clearTimeout(timer);
		this.fitTimers = [];
		if (this.themeTimer) clearTimeout(this.themeTimer);
		this.themeTimer = 0;
		for (const disposable of this.disposables) {
			try {
				disposable.dispose();
			} catch {
				// already disposed
			}
		}
		this.disposables = [];
		if (this.xterm?.element?.parentElement)
			this.xterm.element.parentElement.removeChild(this.xterm.element);
		this.xterm?.dispose();
		this.xterm = null;
		this.fitAddon = null;
		this.listeners.clear();
	}

	private ensureSurface(): Promise<void> {
		if (this.surfaceReady) return this.surfaceReady;
		this.surfaceReady = (async () => {
			const [{ Terminal }, { FitAddon }, _css] = await Promise.all([
				import('@xterm/xterm'),
				import('@xterm/addon-fit'),
				import('@xterm/xterm/css/xterm.css')
			]);
			void _css;
			if (this.disposed) return;
			const xterm = new Terminal({
				cursorBlink: false,
				fontFamily:
					'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace',
				fontSize: 12,
				lineHeight: 1.25,
				scrollback: 5000,
				allowProposedApi: false,
				screenReaderMode: true,
				theme: readTerminalTheme()
			});
			const fitAddon = new FitAddon();
			xterm.loadAddon(fitAddon);
			this.xterm = xterm;
			this.fitAddon = fitAddon;
			this.disposables.push(
				xterm.onData((data) => this.sendInput(data)),
				xterm.onResize(({ cols, rows }) => {
					if (cols === this.lastSize.cols && rows === this.lastSize.rows) return;
					this.lastSize = { cols, rows };
					this.send({ type: 'resize', cols, rows });
				})
			);
		})().catch((error) => {
			this.surfaceReady = null;
			this.setState({
				status: 'unavailable',
				message: `Terminal surface failed to load: ${error instanceof Error ? error.message : String(error)}`,
				exitCode: null
			});
		});
		return this.surfaceReady;
	}

	private watchResize(container: HTMLElement) {
		this.resizeObserver?.disconnect();
		if (typeof ResizeObserver === 'undefined') return;
		this.resizeObserver = new ResizeObserver(() => this.scheduleFit());
		this.resizeObserver.observe(container);
	}

	private watchTheme() {
		if (this.themeObserver || typeof MutationObserver === 'undefined') return;
		this.themeObserver = new MutationObserver(() => {
			if (this.themeTimer) return;
			this.themeTimer = window.setTimeout(() => {
				this.themeTimer = 0;
				this.applyTheme();
			}, THEME_READ_DELAY);
		});
		this.themeObserver.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ['class', 'style', 'data-color-scheme']
		});
		if (document.head) {
			this.themeObserver.observe(document.head, {
				childList: true,
				subtree: true,
				characterData: true
			});
		}
	}

	private teardownObservation() {
		this.resizeObserver?.disconnect();
		this.resizeObserver = null;
		this.themeObserver?.disconnect();
		this.themeObserver = null;
	}

	private applyTheme() {
		if (!this.xterm) return;
		this.xterm.options.theme = readTerminalTheme();
	}

	/**
	 * A split or drag reflows the pane over several frames, and xterm's own fit
	 * runs before the animation settles. Fit now and once more after the usual
	 * settle points so cols/rows never drift from the visible box.
	 */
	private scheduleFit() {
		if (this.disposed) return;
		if (this.fitRaf) cancelAnimationFrame(this.fitRaf);
		for (const timer of this.fitTimers) clearTimeout(timer);
		this.fitTimers = [];
		this.fitRaf = requestAnimationFrame(() => {
			this.fitRaf = 0;
			this.fitNow();
			for (const delay of [50, 150, 400]) {
				this.fitTimers.push(window.setTimeout(() => this.fitNow(), delay));
			}
		});
	}

	private fitNow() {
		if (this.disposed || !this.container || !this.fitAddon || !this.xterm) return;
		const rect = this.container.getBoundingClientRect();
		if (rect.width < 8 || rect.height < 8) return;
		try {
			this.fitAddon.fit();
		} catch {
			// hidden or detached host; the next attach/resize retries
		}
	}

	private connect() {
		if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return;
		if (
			this.socket &&
			(this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)
		) {
			return;
		}
		if (this.state.status === 'exited') return;
		const cols = this.lastSize.cols || 80;
		const rows = this.lastSize.rows || 24;
		const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
		const url = `${protocol}//${window.location.host}/api/terminal?cols=${cols}&rows=${rows}`;
		let socket: WebSocket;
		try {
			socket = new WebSocket(url);
		} catch (error) {
			this.setState({
				status: 'unavailable',
				message: `Terminal bridge offline: ${error instanceof Error ? error.message : String(error)}`,
				exitCode: null
			});
			return;
		}
		this.socket = socket;
		this.setState({ status: 'connecting', message: 'Connecting to shell…', exitCode: null });

		socket.onopen = () => {
			if (this.socket !== socket) return;
			this.setState({ status: 'running', message: 'Shell running', exitCode: null });
			const queued = this.pendingInput;
			this.pendingInput = [];
			for (const data of queued) this.send({ type: 'input', data });
			if (this.lastSize.cols > 0 && this.lastSize.rows > 0) {
				this.send({ type: 'resize', cols: this.lastSize.cols, rows: this.lastSize.rows });
			}
			if (this.container) this.scheduleFit();
		};
		socket.onmessage = (event) => {
			if (this.socket !== socket) return;
			let msg: SocketMessage;
			try {
				msg = JSON.parse(String(event.data)) as SocketMessage;
			} catch {
				return;
			}
			if (msg.type === 'output' && typeof msg.data === 'string') {
				this.xterm?.write(msg.data);
			} else if (msg.type === 'exit') {
				const code = typeof msg.code === 'number' ? msg.code : 0;
				this.xterm?.write(`\r\n\x1b[2m[process exited with code ${code}]\x1b[0m\r\n`);
				this.setState({
					status: 'exited',
					message: `Shell exited with code ${code}`,
					exitCode: code
				});
			} else if (msg.type === 'error') {
				this.setState({
					status: 'unavailable',
					message: msg.message || 'Terminal bridge error',
					exitCode: null
				});
			}
		};
		socket.onclose = () => {
			if (this.socket !== socket) return;
			this.socket = null;
			if (this.state.status === 'running' || this.state.status === 'connecting') {
				this.setState({
					status: 'unavailable',
					message: 'Terminal bridge offline — is the Bun PTY sidecar running?',
					exitCode: null
				});
			}
		};
		socket.onerror = () => {
			// onclose carries the state transition; keep errors quiet here.
		};
	}

	private closeSocket() {
		const socket = this.socket;
		this.socket = null;
		if (!socket) return;
		socket.onopen = null;
		socket.onmessage = null;
		socket.onclose = null;
		socket.onerror = null;
		try {
			socket.close();
		} catch {
			// already closed
		}
	}

	private sendInput(data: string) {
		if (!data) return;
		if (this.socket && this.socket.readyState === WebSocket.OPEN) {
			this.send({ type: 'input', data });
		} else if (this.state.status === 'connecting') {
			this.pendingInput.push(data);
		}
	}

	private send(payload: unknown) {
		if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
		try {
			this.socket.send(JSON.stringify(payload));
		} catch {
			// socket closing
		}
	}
}

const sessions = new Map<string, TerminalSession>();

export function getTerminalSession(sessionId: string): TerminalSession {
	let session = sessions.get(sessionId);
	if (!session) {
		session = new TerminalSession(sessionId);
		sessions.set(sessionId, session);
	}
	return session;
}

/** Close a terminal view for good: kills its shell and drops the session. */
export function disposeTerminalSession(sessionId: string) {
	const session = sessions.get(sessionId);
	if (!session) return;
	sessions.delete(sessionId);
	session.dispose();
}
