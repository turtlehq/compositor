// Standalone client for Horizon StageCommands over the svelte-qml devtools hub (:4320/call).
// App-agnostic transport: never imports from apps/compositor/.

export const DEFAULT_STAGE_PORT = 4320;

export function resolveStageHubUrl(opts = {}) {
	if (typeof opts.url === 'string' && opts.url.trim()) {
		return opts.url.trim().replace(/\/+$/, '');
	}
	const port =
		Number.isInteger(opts.port) && opts.port > 0
			? opts.port
			: Number(process.env.SVELTE_QML_DEVTOOLS_PORT) || DEFAULT_STAGE_PORT;
	return `http://127.0.0.1:${port}`;
}

export function createStageClient(opts = {}) {
	const baseUrl = resolveStageHubUrl(opts);
	const fetchImpl = typeof opts.fetchImpl === 'function' ? opts.fetchImpl : fetch;
	const timeoutMs = Number.isFinite(opts.timeoutMs) && opts.timeoutMs > 0 ? opts.timeoutMs : 8000;
	const defaultActor = typeof opts.actor === 'string' && opts.actor ? opts.actor : 'turtle-agent';
	const defaultOrigin = typeof opts.origin === 'string' && opts.origin ? opts.origin : 'agent';

	async function callHub(method, params = {}) {
		const controller = typeof AbortController === 'function' ? new AbortController() : null;
		const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
		try {
			const res = await fetchImpl(`${baseUrl}/call`, {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ method, params }),
				signal: controller ? controller.signal : undefined
			});
			const text = await res.text();
			let body = null;
			try {
				body = text ? JSON.parse(text) : null;
			} catch {
				body = null;
			}
			if (!res.ok) {
				const msg = (body && typeof body.error === 'string' && body.error) || `Stage hub HTTP ${res.status}`;
				return {
					ok: false,
					error: { code: res.status === 503 ? 'offline' : 'hubError', message: msg, details: { status: res.status, url: baseUrl } }
				};
			}
			return { ok: true, value: body ? body.value : null };
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err);
			return {
				ok: false,
				error: {
					code: 'offline',
					message: `Horizon stage bridge is unreachable at ${baseUrl}: ${message}`,
					details: { url: baseUrl }
				}
			};
		} finally {
			if (timer !== null) clearTimeout(timer);
		}
	}

	return {
		baseUrl,
		callHub,
		snapshot: () => callHub('stageSnapshot', {}),
		listCommands: () => callHub('stageCommands', {}),
		audit: () => callHub('stageAudit', {}),
		runCommand: (command, args = {}, cmdOpts = {}) => {
			const mergedArgs =
				cmdOpts.expectedRevision !== undefined
					? { ...(args || {}), expectedRevision: cmdOpts.expectedRevision }
					: args || {};
			return callHub('runStageCommand', {
				command,
				args: mergedArgs,
				dryRun: Boolean(cmdOpts.dryRun),
				actor: cmdOpts.actor ?? defaultActor,
				origin: cmdOpts.origin ?? defaultOrigin
			});
		},
		problems: () =>
			callHub('runStageCommand', {
				command: 'problems.list',
				args: {},
				actor: defaultActor,
				origin: defaultOrigin
			}),
		history: (limit = 20) =>
			callHub('runStageCommand', {
				command: 'stage.history',
				args: { limit },
				actor: defaultActor,
				origin: defaultOrigin
			}),
		undo: (cmdOpts = {}) =>
			callHub('runStageCommand', {
				command: 'stage.undo',
				args: {},
				dryRun: Boolean(cmdOpts.dryRun),
				actor: cmdOpts.actor ?? defaultActor,
				origin: cmdOpts.origin ?? defaultOrigin
			}),
		redo: (cmdOpts = {}) =>
			callHub('runStageCommand', {
				command: 'stage.redo',
				args: {},
				dryRun: Boolean(cmdOpts.dryRun),
				actor: cmdOpts.actor ?? defaultActor,
				origin: cmdOpts.origin ?? defaultOrigin
			}),
		trellisSync: (direction = 'both') => callHub('trellisSync', { direction })
	};
}
