// Compositor host wedge: an in-memory, duck-typed graph client.
//
// This mirrors the surface of os-sandbox `guest/graph.js` that the ADR-0037
// layout adapter uses (`view` / `list` / `upsertEntity` / `applyDelta` /
// `onMutation`), so the projector and ops below are transport-agnostic. The
// real Trellis HTTP + WS client drops in behind this interface later.

export type Fact = { e: string; a: string; v: unknown };
export type Link = { e1: string; a: string; e2: string };

export interface GraphView {
	id: string;
	type: string;
	archived?: boolean;
	// Known layout attributes (declared so dot access is typed); arbitrary facts
	// still ride the index signature.
	title?: string;
	order?: number;
	active?: boolean;
	mode?: string;
	root?: string;
	parentSpace?: string;
	maximizedSurface?: string;
	direction?: string;
	children?: string[];
	splitPoints?: number[];
	tabs?: string[];
	activeTab?: string | null;
	locked?: boolean;
	grouped?: boolean;
	frameOrder?: string[];
	focusedFrame?: string | null;
	projectionSeeded?: boolean;
	x?: number;
	y?: number;
	w?: number;
	h?: number;
	z?: number;
	minimized?: boolean;
	kind?: string;
	tone?: string;
	busy?: boolean;
	badge?: string | number;
	role?: string;
	chassis?: 'modal' | 'dock';
	open?: boolean;
	dockWidth?: number;
	links: Record<string, string>[];
	backlinks: Record<string, string>[];
	[k: string]: unknown;
}

export interface EntityLinkInput {
	attribute: string;
	targetEntityId: string;
}

export interface DeltaInput {
	facts?: Fact[];
	links?: Link[];
	deleteFacts?: Fact[];
	deleteLinks?: Link[];
}

/**
 * The read side (`view` / `list`) is synchronous so the projector is a pure
 * tree walk. A transport-backed client keeps a local mirror and refreshes it
 * from the mutation stream; `connect()` does the initial fill.
 */
export interface GraphClient {
	view(id: string): GraphView | null;
	list(type: string): GraphView[];
	upsertEntity(
		id: string,
		type: string,
		attrs?: Record<string, unknown>,
		links?: EntityLinkInput[],
		tag?: Record<string, unknown>
	): Promise<void>;
	applyDelta(kind: string, delta?: DeltaInput, tag?: Record<string, unknown>): Promise<void>;
	onMutation(cb: (evt: unknown) => void): () => void;
	opCount(): number | Promise<number>;
	recentOps(n?: number): unknown[] | Promise<unknown[]>;
	/** Optional initial fill for transport-backed clients. */
	connect?(): Promise<void>;
}

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function createGraphClient(): GraphClient {
	const facts: Fact[] = [];
	let links: Link[] = [];
	const listeners = new Set<(evt: unknown) => void>();
	const ops: { kind: string; tag: Record<string, unknown>; at: number }[] = [];

	function view(id: string): GraphView | null {
		const own = facts.filter((f) => f.e === id);
		if (own.length === 0) return null;
		const out: GraphView = { id, type: '', links: [], backlinks: [] };
		for (const f of own) {
			if (f.a === 'type') out.type = String(f.v);
			else out[f.a] = f.v;
		}
		out.links = links.filter((l) => l.e1 === id).map((l) => ({ [l.a]: l.e2 }));
		out.backlinks = links.filter((l) => l.e2 === id).map((l) => ({ [l.a]: l.e1 }));
		return out;
	}

	function list(type: string): GraphView[] {
		const ids = new Set(facts.filter((f) => f.a === 'type' && f.v === type).map((f) => f.e));
		return [...ids].map(view).filter((v): v is GraphView => v !== null);
	}

	function setFact(e: string, a: string, v: unknown) {
		const i = facts.findIndex((f) => f.e === e && f.a === a);
		if (i >= 0) facts[i] = { e, a, v };
		else facts.push({ e, a, v });
	}

	function addLink(e1: string, a: string, e2: string) {
		if (!links.some((l) => l.e1 === e1 && l.a === a && l.e2 === e2)) links.push({ e1, a, e2 });
	}

	function removeLink(e1: string, a: string, e2: string) {
		links = links.filter((l) => !(l.e1 === e1 && l.a === a && l.e2 === e2));
	}

	function emit(tag: Record<string, unknown>) {
		const evt = { type: 'mutation', op: { tag }, ops: ops.length };
		for (const fn of listeners) {
			try {
				fn(evt);
			} catch {
				// a bad subscriber must not break a mutation
			}
		}
	}

	async function upsertEntity(
		id: string,
		type: string,
		attrs: Record<string, unknown> = {},
		entityLinks: EntityLinkInput[] = [],
		tag: Record<string, unknown> = {}
	) {
		if (!view(id)) setFact(id, 'type', type);
		for (const [a, v] of Object.entries(attrs)) setFact(id, a, v);
		for (const l of entityLinks) addLink(id, l.attribute, l.targetEntityId);
		ops.push({ kind: 'upsert', tag, at: Date.now() });
		emit(tag);
	}

	async function applyDelta(
		kind: string,
		delta: DeltaInput = {},
		tag: Record<string, unknown> = {}
	) {
		for (const d of delta.deleteFacts ?? []) {
			const i = facts.findIndex((f) => f.e === d.e && f.a === d.a && sameValue(f.v, d.v));
			if (i >= 0) facts.splice(i, 1);
		}
		for (const d of delta.deleteLinks ?? []) removeLink(d.e1, d.a, d.e2);
		for (const f of delta.facts ?? []) setFact(f.e, f.a, f.v);
		for (const l of delta.links ?? []) addLink(l.e1, l.a, l.e2);
		ops.push({ kind, tag, at: Date.now() });
		emit(tag);
	}

	return {
		view,
		list,
		upsertEntity,
		applyDelta,
		onMutation(cb) {
			listeners.add(cb);
			return () => listeners.delete(cb);
		},
		opCount: () => ops.length,
		recentOps: (n = 1) => ops.slice(-n)
	};
}
