// Compositor host: the transport-backed graph client.
//
// Implements the same `GraphClient` interface as ./graph.ts against the turtleOS
// supervisor's graph HTTP surface, so ./project.ts and ./ops.ts run unchanged
// over either. Because the projector reads synchronously (`view`/`list`), this
// client keeps a **local mirror** of the layout entity types and keeps it fresh:
//
//   connect()   → initial fill (GET /graph/entities?type=)
//   applyDelta  → POST /graph/mutate, then refresh the mirror
//   onMutation  → SSE /graph/events; each frame refreshes the mirror, then notifies
//
// Endpoints:
//   GET  /graph/entity/:id  · GET /graph/entities?type=  · POST /graph/mutate
//   GET  /graph/events (SSE) · GET /graph/stats · GET /graph/ops

import type { DeltaInput, EntityLinkInput, Fact, GraphClient, GraphView } from './graph.js';

export interface TrellisClientOptions {
	baseUrl: string;
	agentId?: string;
	sessionId?: string;
	/** Injectable for tests; defaults to global fetch. */
	fetch?: typeof fetch;
}

/** Entity types the Stage projects. Small, bounded — safe to mirror wholesale. */
export const LAYOUT_TYPES = ['Space', 'Split', 'Pane', 'Surface'];

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const trimBase = (baseUrl: string) => baseUrl.replace(/\/+$/, '');

export function createTrellisGraphClient({
	baseUrl,
	agentId = 'agent:compositor',
	sessionId,
	fetch: fetchImpl = globalThis.fetch
}: TrellisClientOptions): GraphClient {
	const base = trimBase(baseUrl);
	const tag: Record<string, unknown> = { agentId, ...(sessionId ? { sessionId } : {}) };

	const cache = new Map<string, GraphView>();
	const subscribers = new Set<(evt: unknown) => void>();
	let refreshChain: Promise<void> = Promise.resolve();
	let sseStarted = false;

	function headers(extra: Record<string, string> = {}): Record<string, string> {
		return {
			'content-type': 'application/json',
			'X-TurtleOS-Agent': agentId,
			...(sessionId ? { 'X-TurtleOS-Session': sessionId } : {}),
			...extra
		};
	}

	function view(id: string): GraphView | null {
		return cache.get(id) ?? null;
	}

	function list(type: string): GraphView[] {
		return [...cache.values()].filter((v) => v.type === type);
	}

	async function fetchList(type: string): Promise<GraphView[]> {
		const res = await fetchImpl(`${base}/graph/entities?type=${encodeURIComponent(type)}`);
		if (!res.ok) throw new Error(`list ${type}: ${res.status}`);
		return (await res.json()) as GraphView[];
	}

	/** Refill the mirror for the layout types; serialized so refreshes don't race. */
	function refresh(): Promise<void> {
		refreshChain = refreshChain
			.then(async () => {
				for (const type of LAYOUT_TYPES) {
					const rows = await fetchList(type);
					for (const [id, cached] of [...cache]) {
						if (cached.type === type) cache.delete(id);
					}
					for (const row of rows) cache.set(row.id, row);
				}
			})
			.catch(() => {
				// offline / transient — keep the last good mirror
			});
		return refreshChain;
	}

	async function applyDelta(
		kind: string,
		delta: DeltaInput = {},
		opTag: Record<string, unknown> = tag
	): Promise<void> {
		const res = await fetchImpl(`${base}/graph/mutate`, {
			method: 'POST',
			headers: headers(),
			body: JSON.stringify({
				kind,
				facts: delta.facts ?? [],
				links: delta.links ?? [],
				deleteFacts: delta.deleteFacts ?? [],
				deleteLinks: delta.deleteLinks ?? [],
				tag: opTag
			})
		});
		if (!res.ok) throw new Error(`applyDelta ${kind}: ${res.status} ${await res.text()}`);
		await refresh();
		notify({ type: 'mutation', source: 'client' });
	}

	async function upsertEntity(
		id: string,
		type: string,
		attrs: Record<string, unknown> = {},
		links: EntityLinkInput[] = [],
		opTag: Record<string, unknown> = tag
	): Promise<void> {
		const existing = cache.get(id) ?? null;
		const facts: Fact[] = [];
		const deleteFacts: Fact[] = [];
		if (!existing) facts.push({ e: id, a: 'type', v: type });
		for (const [a, v] of Object.entries(attrs)) {
			if (existing && existing[a] !== undefined && !sameValue(existing[a], v)) {
				deleteFacts.push({ e: id, a, v: existing[a] });
			}
			facts.push({ e: id, a, v });
		}
		const linkFacts = links.map((l) => ({ e1: id, a: l.attribute, e2: l.targetEntityId }));
		await applyDelta('addFacts', { facts, links: linkFacts, deleteFacts }, opTag);
	}

	function notify(evt: unknown) {
		for (const cb of subscribers) {
			try {
				cb(evt);
			} catch {
				// a bad subscriber must not break the stream
			}
		}
	}

	/** SSE over fetch (browser, Bun, Node 20+). One connection per client. */
	function startSse() {
		if (sseStarted) return;
		sseStarted = true;
		void (async () => {
			try {
				const res = await fetchImpl(`${base}/graph/events`, {
					headers: { accept: 'text/event-stream' }
				});
				if (!res.ok || !res.body) return;
				const reader = res.body.getReader();
				const decoder = new TextDecoder();
				let buf = '';
				for (;;) {
					const { done, value } = await reader.read();
					if (done) break;
					buf += decoder.decode(value, { stream: true });
					const blocks = buf.split('\n\n');
					buf = blocks.pop() ?? '';
					for (const block of blocks) {
						const line = block.split('\n').find((l) => l.startsWith('data: '));
						if (!line) continue;
						let evt: unknown = null;
						try {
							evt = JSON.parse(line.slice(6));
						} catch {
							continue;
						}
						await refresh();
						notify(evt);
					}
				}
			} catch {
				// transport dropped; the host keeps the last mirror
			}
		})();
	}

	function onMutation(cb: (evt: unknown) => void): () => void {
		subscribers.add(cb);
		startSse();
		return () => subscribers.delete(cb);
	}

	async function opCount(): Promise<number> {
		const res = await fetchImpl(`${base}/graph/stats`);
		if (!res.ok) return 0;
		const stats = (await res.json()) as { ops?: number };
		return stats.ops ?? 0;
	}

	async function recentOps(n = 1): Promise<unknown[]> {
		const res = await fetchImpl(`${base}/graph/ops?limit=${n}`);
		if (!res.ok) return [];
		return (await res.json()) as unknown[];
	}

	async function connect(): Promise<void> {
		await refresh();
	}

	return { view, list, upsertEntity, applyDelta, onMutation, opCount, recentOps, connect };
}
